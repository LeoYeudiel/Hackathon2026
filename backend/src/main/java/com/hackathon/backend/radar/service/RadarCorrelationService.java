package com.hackathon.backend.radar.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.config.AwsS3Properties;
import com.hackathon.backend.exception.InvalidFileException;
import com.hackathon.backend.radar.dto.AwsPipelineStatus;
import com.hackathon.backend.radar.dto.CorrelatedCloudRow;
import com.hackathon.backend.radar.dto.DailySpendPoint;
import com.hackathon.backend.radar.dto.ExecutiveFinding;
import com.hackathon.backend.radar.dto.RadarAnalysisResponse;
import com.hackathon.backend.radar.dto.RadarChartsData;
import com.hackathon.backend.radar.dto.RadarKpis;
import com.hackathon.backend.radar.dto.RadarStatusResponse;
import com.hackathon.backend.radar.dto.ServiceEfficiencyPoint;
import com.hackathon.backend.radar.dto.SourceUploadSummary;
import com.hackathon.backend.radar.dto.WasteCategoryPoint;
import com.hackathon.backend.radar.model.CloudUsageRecord;
import com.hackathon.backend.radar.model.DataSourceType;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

@Service
public class RadarCorrelationService {

    private static final Logger log = LoggerFactory.getLogger(RadarCorrelationService.class);
    private static final int MAX_RESOURCE_BUCKETS_PER_SOURCE = 5_000;
    private static final int MAX_CORRELATED_ROWS_IN_RESPONSE = 120;

    private static final String CAT_IDLE_RIGHTSIZING = "Ociosidad 24/7 & Rightsizing";
    private static final String CAT_NET_SERVERLESS_LOGS = "Red, Serverless & Logs";
    private static final String CAT_BEDROCK_TOKENS = "GenAI Bedrock Tokens";
    private static final String CAT_ZOMBIES_UNTAGGED = "Zombis & Sin Etiquetas";

    private final RadarDatasetParser parser;
    private final RadarSampleDataService sampleDataService;
    private final AthenaQueryService athenaQueryService;
    private final BedrockInsightsService bedrockInsightsService;
    private final S3Client s3Client;
    private final AwsS3Properties s3Properties;
    private final AwsRadarProperties radarProperties;
    private final ObjectMapper objectMapper;
    private final RadarPersistenceService persistenceService;

    private final Map<String, WorkspaceState> workspaces = new ConcurrentHashMap<>();

    public RadarCorrelationService(
            RadarDatasetParser parser,
            RadarSampleDataService sampleDataService,
            AthenaQueryService athenaQueryService,
            BedrockInsightsService bedrockInsightsService,
            S3Client s3Client,
            AwsS3Properties s3Properties,
            AwsRadarProperties radarProperties,
            ObjectMapper objectMapper) {
        this(
                parser,
                sampleDataService,
                athenaQueryService,
                bedrockInsightsService,
                s3Client,
                s3Properties,
                radarProperties,
                objectMapper,
                null);
    }

    @Autowired
    public RadarCorrelationService(
            RadarDatasetParser parser,
            RadarSampleDataService sampleDataService,
            AthenaQueryService athenaQueryService,
            BedrockInsightsService bedrockInsightsService,
            S3Client s3Client,
            AwsS3Properties s3Properties,
            AwsRadarProperties radarProperties,
            ObjectMapper objectMapper,
            RadarPersistenceService persistenceService) {
        this.parser = parser;
        this.sampleDataService = sampleDataService;
        this.athenaQueryService = athenaQueryService;
        this.bedrockInsightsService = bedrockInsightsService;
        this.s3Client = s3Client;
        this.s3Properties = s3Properties;
        this.radarProperties = radarProperties;
        this.objectMapper = objectMapper;
        this.persistenceService = persistenceService;
    }

    public RadarStatusResponse getStatus(String workspaceId) {
        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        if (state.latestAnalysis == null && persistenceService != null) {
            persistenceService.findLatestAnalysis(workspaceId).ifPresent(saved -> {
                state.latestAnalysis = saved;
                restoreSummariesFromAnalysis(state, saved);
            });
        }
        List<SourceUploadSummary> summaries = buildSourceSummaries(state);
        long loadedSources = summaries.stream().filter(s -> s.recordCount() > 0).count();
        boolean hasLatest = state.latestAnalysis != null
                || (persistenceService != null && persistenceService.hasLatestAnalysis(workspaceId));
        return new RadarStatusResponse(
                buildAwsStatus(),
                summaries,
                loadedSources >= 2,
                hasLatest);
    }

    public SourceUploadSummary uploadSource(
            DataSourceType sourceType,
            String fileName,
            String contentType,
            InputStream inputStream,
            long sizeBytes,
            String workspaceId) {
        if (inputStream == null || sizeBytes == 0) {
            throw new InvalidFileException("El archivo cargado está vacío.");
        }

        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        String safeFileName = sanitizeFileName(fileName);
        String s3Key = sourceType.getS3Folder() + "/" + UUID.randomUUID() + "_" + safeFileName;

        SourceAggregate aggregate = new SourceAggregate(sourceType);
        boolean storedInS3 = false;
        long recordCount;

        if (radarProperties.isS3IngestionEnabled()) {
            Path tempFile = null;
            try {
                tempFile = Files.createTempFile("radar-ingest-", ".tmp");
                Files.copy(inputStream, tempFile, StandardCopyOption.REPLACE_EXISTING);
                try (InputStream parseIn = Files.newInputStream(tempFile)) {
                    recordCount = parser.streamParse(parseIn, safeFileName, sourceType, aggregate::accept);
                }
                storedInS3 = pushTempFileToS3(s3Key, contentType, tempFile);
            } catch (IOException ex) {
                throw new InvalidFileException("Error procesando el stream del archivo " + safeFileName);
            } finally {
                if (tempFile != null) {
                    try {
                        Files.deleteIfExists(tempFile);
                    } catch (IOException ignored) {
                    }
                }
            }
        } else {
            recordCount = parser.streamParse(inputStream, safeFileName, sourceType, aggregate::accept);
        }

        state.aggregates.put(sourceType, aggregate);
        SourceUploadSummary summary = new SourceUploadSummary(
                sourceType,
                sourceType.getDisplayName(),
                sourceType.getServiceName(),
                safeFileName,
                storedInS3 ? s3Key : "local://" + s3Key,
                storedInS3,
                recordCount,
                storedInS3 ? "Ingestado en Amazon S3" : "Cargado en motor streaming",
                Instant.now());

        state.summaries.put(sourceType, summary);
        return summary;
    }

    public RadarAnalysisResponse loadDemoAndAnalyze(String workspaceId) {
        return loadDemoAndAnalyze(workspaceId, null, "es");
    }

    public RadarAnalysisResponse loadDemoAndAnalyze(String workspaceId, List<DataSourceType> selectedSources) {
        return loadDemoAndAnalyze(workspaceId, selectedSources, "es");
    }

    public RadarAnalysisResponse loadDemoAndAnalyze(
            String workspaceId, List<DataSourceType> selectedSources, String language) {
        List<DataSourceType> targets =
                selectedSources != null && selectedSources.size() >= 2
                        ? selectedSources.stream().distinct().toList()
                        : Arrays.asList(DataSourceType.values());

        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        state.aggregates.clear();
        state.summaries.clear();

        for (DataSourceType type : targets) {
            var sample = sampleDataService.openSampleStream(type);
            try (InputStream stream = sample.inputStream()) {
                uploadSource(type, sample.fileName(), sample.contentType(), stream, sample.sizeBytes(), workspaceId);
            } catch (IOException ex) {
                throw new InvalidFileException("Error leyendo muestra " + sample.fileName());
            }
        }
        return analyze(workspaceId, language);
    }

    public Optional<RadarAnalysisResponse> getLatestAnalysis(String workspaceId) {
        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        if (state.latestAnalysis != null) {
            return Optional.of(state.latestAnalysis);
        }
        if (persistenceService != null) {
            Optional<RadarAnalysisResponse> persisted = persistenceService.findLatestAnalysis(workspaceId);
            persisted.ifPresent(saved -> {
                state.latestAnalysis = saved;
                restoreSummariesFromAnalysis(state, saved);
            });
            return persisted;
        }
        return Optional.empty();
    }

    private void restoreSummariesFromAnalysis(WorkspaceState state, RadarAnalysisResponse saved) {
        if (saved.sources() == null || !state.summaries.isEmpty()) {
            return;
        }
        for (SourceUploadSummary summary : saved.sources()) {
            if (summary.sourceType() != null && summary.recordCount() > 0) {
                state.summaries.put(summary.sourceType(), summary);
            }
        }
    }

    public RadarAnalysisResponse analyze(String workspaceId) {
        return analyze(workspaceId, "es");
    }

    public RadarAnalysisResponse analyze(String workspaceId, String language) {
        String lang = "en".equalsIgnoreCase(language) ? "en" : "es";
        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        if (state.aggregates.size() < 2) {
            throw new InvalidFileException("en".equals(lang)
                    ? "Upload at least 2 distinct AWS sources to run FinOps correlation."
                    : "Carga al menos 2 fuentes AWS distintas para ejecutar el cruce FinOps.");
        }

        MergedMetrics merged = mergeWorkspaceAggregates(state);
        List<CorrelatedCloudRow> evaluatedResources = evaluateResources(merged.resources, lang);

        Optional<List<Map<String, String>>> athenaSummary = athenaQueryService.runCrossSourceSummaryQuery();
        boolean usedAthena = athenaSummary.isPresent();

        String analysisId = "FIN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        List<CorrelatedCloudRow> topAnomalousRows = evaluatedResources.stream()
                .limit(MAX_CORRELATED_ROWS_IN_RESPONSE)
                .toList();
        pushCuratedRowsToS3IfEnabled(analysisId, topAnomalousRows);

        RadarKpis kpis = computeKpis(merged, evaluatedResources);
        List<DailySpendPoint> dailyTrend = buildDailyTrend(merged.daily);
        List<ServiceEfficiencyPoint> serviceEfficiency = buildServiceEfficiency(merged.serviceEnv, evaluatedResources);
        List<WasteCategoryPoint> wasteByCategory = buildWasteCategories(evaluatedResources);
        RadarChartsData charts = new RadarChartsData(dailyTrend, serviceEfficiency, wasteByCategory);

        List<ExecutiveFinding> deterministicFindings = buildFinOpsFindings(
                kpis, dailyTrend, evaluatedResources, wasteByCategory, state, lang);
        String evidenceSummary = buildStatisticalSummary(kpis, topAnomalousRows, athenaSummary.orElse(List.of()));

        BedrockInsightsService.BedrockGenerationResult rawBedrockResult = "en".equals(lang)
                ? bedrockInsightsService.synthesizeTopFindings(deterministicFindings, evidenceSummary, lang)
                : bedrockInsightsService.synthesizeTopFindings(deterministicFindings, evidenceSummary);
        BedrockInsightsService.BedrockGenerationResult bedrockResult = rawBedrockResult != null
                ? rawBedrockResult
                : new BedrockInsightsService.BedrockGenerationResult(false, deterministicFindings);

        String engineLabel = resolveEngineLabel(state, usedAthena, bedrockResult.usedBedrock());

        RadarAnalysisResponse response = new RadarAnalysisResponse(
                analysisId,
                Instant.now(),
                engineLabel,
                usedAthena,
                bedrockResult.usedBedrock(),
                buildAwsStatus(),
                kpis,
                bedrockResult.findings(),
                charts,
                topAnomalousRows,
                buildSourceSummaries(state));

        state.latestAnalysis = response;
        if (persistenceService != null) {
            persistenceService.saveAnalysis(workspaceId, response);
        }
        return response;
    }

    private MergedMetrics mergeWorkspaceAggregates(WorkspaceState state) {
        MergedMetrics merged = new MergedMetrics();
        for (SourceAggregate agg : state.aggregates.values()) {
            merged.totalRecords += agg.recordCount;
            merged.totalCostUsd += agg.totalCostUsd;
            merged.untaggedSpendUsd += agg.untaggedSpendUsd;

            agg.daily.forEach((date, d) -> merged.daily
                    .computeIfAbsent(date, k -> new DailyAgg())
                    .merge(d));

            agg.serviceEnv.forEach((key, se) -> merged.serviceEnv
                    .computeIfAbsent(key, k -> new ServiceEnvAgg(se.service, se.environment))
                    .merge(se));

            agg.resources.forEach((key, res) -> merged.resources
                    .computeIfAbsent(key, k -> new ResourceAgg(
                            res.latestDate, res.accountId, res.region, res.environment,
                            res.service, res.resourceId, res.resourceType, res.ownerTag, res.state))
                    .merge(res));
        }
        return merged;
    }

    private List<CorrelatedCloudRow> evaluateResources(Map<String, ResourceAgg> resourceMap, String lang) {
        boolean en = "en".equals(lang);
        List<CorrelatedCloudRow> rows = new ArrayList<>(resourceMap.size());

        for (ResourceAgg r : resourceMap.values()) {
            double avgCpu = r.cpuSamples > 0 ? round2(r.cpuSum / r.cpuSamples) : 0.0;
            int avgIdle = r.samples > 0 ? (int) Math.round((double) r.idleHoursSum / r.samples) : 0;
            double avgError = r.samples > 0 ? round2(r.errorRateSum / r.samples) : 0.0;
            double avgNetGb = r.samples > 0 ? round2(r.networkGbSum / r.samples) : 0.0;
            boolean untagged = "untagged".equalsIgnoreCase(r.ownerTag);
            boolean nonProd = "dev".equals(r.environment) || "staging".equals(r.environment) || "qa".equals(r.environment);

            double wasteUsd = 0.0;
            double score = 0.0;
            String wasteCategory = "Operación Óptima";
            List<String> reasons = new ArrayList<>();

            String svcLower = r.service.toLowerCase(Locale.ROOT);

            if ("unattached".equals(r.state) || "unused".equals(r.state)
                    || (svcLower.contains("elb") && r.requestsSum == 0)) {
                wasteUsd = r.costUsd;
                wasteCategory = CAT_ZOMBIES_UNTAGGED;
                score = Math.max(score, 92.0);
                reasons.add(en
                        ? "Orphan/zombie resource (" + r.state + ") with no active traffic"
                        : "Recurso huérfano/zombi (" + r.state + ") sin tráfico activo");
            } else if (svcLower.contains("bedrock")) {
                boolean premiumModel = r.resourceType.toLowerCase(Locale.ROOT).contains("sonnet")
                        || r.resourceType.toLowerCase(Locale.ROOT).contains("opus");
                if (premiumModel && r.tokensSum > 1_000_000L * Math.max(1, r.samples / 3)) {
                    wasteUsd = round2(r.costUsd * 0.58);
                    wasteCategory = CAT_BEDROCK_TOKENS;
                    score = Math.max(score, 84.0);
                    reasons.add(en
                            ? String.format("Spike of %,d tokens on %s without model routing/caching", r.tokensSum, r.resourceType)
                            : String.format("Pico de %,d tokens en %s sin model routing/caché", r.tokensSum, r.resourceType));
                }
            } else if (svcLower.contains("nat") && avgNetGb >= 180.0) {
                wasteUsd = round2(r.networkGbSum * 0.045 * 0.72);
                wasteCategory = CAT_NET_SERVERLESS_LOGS;
                score = Math.max(score, 86.0);
                reasons.add(en
                        ? String.format("Outbound traffic %.0f GB via NAT Gateway without VPC Endpoint", r.networkGbSum)
                        : String.format("Tráfico saliente %.0f GB vía NAT Gateway sin VPC Endpoint", r.networkGbSum));
            } else if (svcLower.contains("lambda") && avgError >= 18.0) {
                wasteUsd = round2(r.costUsd * Math.min(0.75, avgError / 100.0));
                wasteCategory = CAT_NET_SERVERLESS_LOGS;
                score = Math.max(score, 88.0);
                reasons.add(en
                        ? String.format("Lambda retry storm (%.1f%% error rate)", avgError)
                        : String.format("Tormenta de reintentos Lambda (%.1f%% error rate)", avgError));
            } else if (svcLower.contains("cloudwatch")
                    && (r.resourceType.toLowerCase(Locale.ROOT).contains("noretention") || avgNetGb >= 25.0)) {
                wasteUsd = round2(r.costUsd * 0.55);
                wasteCategory = CAT_NET_SERVERLESS_LOGS;
                score = Math.max(score, 78.0);
                reasons.add(en
                        ? "Log Group without retention policy and excessive debug ingestion"
                        : "Log Group sin retención con ingesta debug desbordada");
            } else if (svcLower.contains("s3") && r.resourceType.toLowerCase(Locale.ROOT).contains("nolifecycle")) {
                wasteUsd = round2(r.costUsd * 0.48);
                wasteCategory = CAT_ZOMBIES_UNTAGGED;
                score = Math.max(score, 70.0);
                reasons.add(en
                        ? "Cold objects in S3 Standard without Lifecycle policy"
                        : "Objetos fríos en S3 Standard sin política de Lifecycle");
            } else if ((svcLower.contains("ec2") || svcLower.contains("rds")) && nonProd
                    && (avgIdle >= 12 || (avgCpu > 0 && avgCpu < 12.0))) {
                double ratio = (avgCpu > 0 && avgCpu < 12.0 && avgIdle >= 12) ? 0.65 : 0.50;
                wasteUsd = round2(r.costUsd * ratio);
                wasteCategory = CAT_IDLE_RIGHTSIZING;
                score = Math.max(score, 80.0 + Math.min(15.0, (12.0 - avgCpu)));
                reasons.add(en
                        ? String.format("%s env (%s) running 24/7 at %.1f%% CPU and %dh idle/day",
                                r.environment, r.resourceType, avgCpu, avgIdle)
                        : String.format("Entorno %s (%s) 24/7 con CPU %.1f%% y %dh ociosas/día",
                                r.environment, r.resourceType, avgCpu, avgIdle));
            } else if (svcLower.contains("billing") && (avgNetGb >= 120.0 || r.tokensSum > 100_000)) {
                wasteUsd = round2(r.costUsd * 0.35);
                wasteCategory = svcLower.contains("bedrock")
                        ? CAT_BEDROCK_TOKENS
                        : CAT_NET_SERVERLESS_LOGS;
                score = Math.max(score, 62.0);
                reasons.add(en ? "CUR billing line spend deviation" : "Desviación en línea de facturación CUR");
            }

            if (untagged) {
                if (wasteUsd == 0.0) {
                    wasteUsd = round2(r.costUsd * 0.15);
                    wasteCategory = CAT_ZOMBIES_UNTAGGED;
                }
                score = Math.min(100.0, score + 8.0);
                reasons.add(en ? "Missing Owner tag (No governance)" : "Sin tag Owner (Sin gobierno)");
            }

            boolean anomalous = !reasons.isEmpty() && score >= 35.0;
            String reasonText = reasons.isEmpty()
                    ? (en ? "Usage within FinOps baseline" : "Consumo dentro de línea base FinOps")
                    : String.join(" • ", reasons);

            rows.add(new CorrelatedCloudRow(
                    r.latestDate,
                    r.accountId,
                    r.region,
                    r.environment,
                    r.service,
                    r.resourceId,
                    r.resourceType,
                    r.ownerTag,
                    r.state,
                    round2(r.costUsd),
                    round2(wasteUsd),
                    avgCpu,
                    avgIdle,
                    r.requestsSum,
                    r.tokensSum,
                    wasteCategory,
                    round2(Math.min(100.0, score)),
                    anomalous,
                    reasonText));
        }

        rows.sort(Comparator.comparingDouble(CorrelatedCloudRow::anomalyScore).reversed()
                .thenComparing(Comparator.comparingDouble(CorrelatedCloudRow::estimatedWasteUsd).reversed()));
        return rows;
    }

    private RadarKpis computeKpis(MergedMetrics merged, List<CorrelatedCloudRow> evaluatedResources) {
        double totalSpend = round2(merged.totalCostUsd);
        double totalWaste = round2(evaluatedResources.stream()
                .mapToDouble(CorrelatedCloudRow::estimatedWasteUsd)
                .sum());
        double wastePct = totalSpend > 0 ? round2((totalWaste / totalSpend) * 100.0) : 0.0;
        double annualizedSavings = round2(totalWaste * 12.0);
        int anomaliesCount = (int) evaluatedResources.stream().filter(CorrelatedCloudRow::anomalous).count();

        return new RadarKpis(
                totalSpend,
                totalWaste,
                wastePct,
                annualizedSavings,
                round2(merged.untaggedSpendUsd),
                merged.totalRecords,
                evaluatedResources.size(),
                anomaliesCount);
    }

    private List<DailySpendPoint> buildDailyTrend(Map<String, DailyAgg> dailyMap) {
        if (dailyMap.isEmpty()) {
            return List.of();
        }
        double[] values = dailyMap.values().stream().mapToDouble(d -> d.costUsd).toArray();
        double median = computeMedian(values);
        double[] absDevs = Arrays.stream(values).map(v -> Math.abs(v - median)).toArray();
        double mad = Math.max(1.0, computeMedian(absDevs));

        List<DailySpendPoint> points = new ArrayList<>(dailyMap.size());
        for (Map.Entry<String, DailyAgg> entry : dailyMap.entrySet()) {
            double actual = round2(entry.getValue().costUsd);
            double zRobust = 0.6745 * (actual - median) / mad;
            boolean anomalous = zRobust >= 1.5 || actual > median * 1.18;
            points.add(new DailySpendPoint(
                    entry.getKey(),
                    actual,
                    round2(median),
                    round2(Math.max(0.0, actual - median)),
                    anomalous));
        }
        return points;
    }

    private List<ServiceEfficiencyPoint> buildServiceEfficiency(
            Map<String, ServiceEnvAgg> serviceEnvMap,
            List<CorrelatedCloudRow> evaluatedResources) {
        Map<String, Double> wasteBySvcEnv = new HashMap<>();
        Map<String, Integer> anomaliesBySvcEnv = new HashMap<>();
        for (CorrelatedCloudRow row : evaluatedResources) {
            String key = row.service() + "|" + row.environment();
            wasteBySvcEnv.merge(key, row.estimatedWasteUsd(), Double::sum);
            if (row.anomalous()) {
                anomaliesBySvcEnv.merge(key, 1, Integer::sum);
            }
        }

        return serviceEnvMap.values().stream()
                .map(se -> {
                    String key = se.service + "|" + se.environment;
                    double waste = round2(wasteBySvcEnv.getOrDefault(key, 0.0));
                    int anomCount = anomaliesBySvcEnv.getOrDefault(key, 0);
                    double util = se.cpuSamples > 0
                            ? round2(se.cpuSum / se.cpuSamples)
                            : (se.costUsd > 0 ? round2(Math.max(5.0, 100.0 - (waste / se.costUsd) * 100.0)) : 50.0);
                    return new ServiceEfficiencyPoint(
                            se.service,
                            se.environment,
                            round2(se.costUsd),
                            waste,
                            util,
                            anomCount,
                            waste > 0 && (waste / Math.max(1.0, se.costUsd)) >= 0.25);
                })
                .sorted(Comparator.comparingDouble(ServiceEfficiencyPoint::wasteCostUsd).reversed())
                .limit(12)
                .toList();
    }

    private List<WasteCategoryPoint> buildWasteCategories(List<CorrelatedCloudRow> evaluatedResources) {
        Map<String, Double> byCat = new LinkedHashMap<>();
        byCat.put(CAT_IDLE_RIGHTSIZING, 0.0);
        byCat.put(CAT_NET_SERVERLESS_LOGS, 0.0);
        byCat.put(CAT_BEDROCK_TOKENS, 0.0);
        byCat.put(CAT_ZOMBIES_UNTAGGED, 0.0);

        for (CorrelatedCloudRow r : evaluatedResources) {
            if (r.estimatedWasteUsd() > 0 && byCat.containsKey(r.wasteCategory())) {
                byCat.merge(r.wasteCategory(), r.estimatedWasteUsd(), Double::sum);
            }
        }

        double total = Math.max(1.0, byCat.values().stream().mapToDouble(Double::doubleValue).sum());
        return byCat.entrySet().stream()
                .map(e -> new WasteCategoryPoint(
                        e.getKey(),
                        round2(e.getValue()),
                        round2((e.getValue() / total) * 100.0)))
                .toList();
    }

    private List<ExecutiveFinding> buildFinOpsFindings(
            RadarKpis kpis,
            List<DailySpendPoint> dailyTrend,
            List<CorrelatedCloudRow> evaluatedResources,
            List<WasteCategoryPoint> wasteByCategory,
            WorkspaceState state,
            String lang) {
        boolean en = "en".equals(lang);

        Map<String, Double> catTotals = wasteByCategory.stream()
                .collect(LinkedHashMap::new, (m, c) -> m.put(c.category(), c.amountUsd()), Map::putAll);

        double idleWaste = catTotals.getOrDefault(CAT_IDLE_RIGHTSIZING, 0.0);
        double netLogsWaste = catTotals.getOrDefault(CAT_NET_SERVERLESS_LOGS, 0.0);
        double bedrockWaste = catTotals.getOrDefault(CAT_BEDROCK_TOKENS, 0.0);
        double zombieWaste = catTotals.getOrDefault(CAT_ZOMBIES_UNTAGGED, 0.0);

        List<CorrelatedCloudRow> idleRows = evaluatedResources.stream()
                .filter(r -> CAT_IDLE_RIGHTSIZING.equals(r.wasteCategory()) && r.estimatedWasteUsd() > 0)
                .toList();
        double avgIdleCpu = idleRows.stream().mapToDouble(CorrelatedCloudRow::avgCpuPct).average().orElse(6.2);

        List<CorrelatedCloudRow> netRows = evaluatedResources.stream()
                .filter(r -> CAT_NET_SERVERLESS_LOGS.equals(r.wasteCategory()) && r.estimatedWasteUsd() > 0)
                .toList();

        List<CorrelatedCloudRow> bedrockRows = evaluatedResources.stream()
                .filter(r -> CAT_BEDROCK_TOKENS.equals(r.wasteCategory()) && r.estimatedWasteUsd() > 0)
                .toList();
        long totalBedrockTokens = bedrockRows.stream().mapToLong(CorrelatedCloudRow::tokensUsed).sum();

        List<CorrelatedCloudRow> zombieRows = evaluatedResources.stream()
                .filter(r -> CAT_ZOMBIES_UNTAGGED.equals(r.wasteCategory()) && r.estimatedWasteUsd() > 0)
                .toList();

        long anomalousDays = dailyTrend.stream().filter(DailySpendPoint::anomalous).count();

        List<ExecutiveFinding> ordered = new ArrayList<>(3);

        if (idleWaste > 0.0 && !idleRows.isEmpty()) {
            ordered.add(buildIdleFinding(idleWaste, idleRows, avgIdleCpu, state, en));
        }

        double combinedAnomalyWaste = round2(netLogsWaste + bedrockWaste);
        if (combinedAnomalyWaste > 0.0 && (!netRows.isEmpty() || !bedrockRows.isEmpty())) {
            ordered.add(buildNetBedrockFinding(
                    combinedAnomalyWaste, anomalousDays, netRows, bedrockRows, totalBedrockTokens, en));
        }

        if (zombieWaste > 0.0 && (!zombieRows.isEmpty() || kpis.untaggedSpendUsd() > 0.0)) {
            ordered.add(buildZombieUntaggedFinding(
                    kpis, zombieWaste, zombieRows, state, en));
        }

        if (ordered.isEmpty()) {
            return List.of();
        }

        ordered.sort(Comparator.comparingDouble(ExecutiveFinding::financialImpactUsd).reversed());

        List<ExecutiveFinding> ranked = new ArrayList<>(ordered.size());
        for (int i = 0; i < ordered.size(); i++) {
            ExecutiveFinding f = ordered.get(i);
            ranked.add(new ExecutiveFinding(
                    i + 1,
                    i == 0 ? "CRITICO" : "ALTO",
                    f.title(),
                    f.executiveSummary(),
                    f.rootCause(),
                    f.recommendation(),
                    f.financialImpactUsd(),
                    f.annualizedSavingsUsd(),
                    f.deltaPercentage(),
                    f.sourcesCrossed(),
                    f.evidenceSql(),
                    f.supportingMetrics()));
        }
        return ranked;
    }

    private ExecutiveFinding buildIdleFinding(
            double idleWaste,
            List<CorrelatedCloudRow> idleRows,
            double avgIdleCpu,
            WorkspaceState state,
            boolean en) {
        boolean hasEc2 = idleRows.stream().anyMatch(r -> r.service().toLowerCase(Locale.ROOT).contains("ec2"));
        boolean hasRds = idleRows.stream().anyMatch(r -> r.service().toLowerCase(Locale.ROOT).contains("rds"));

        List<String> idleServiceLabels = new ArrayList<>();
        List<String> sourcesCrossed = new ArrayList<>();
        if (state.aggregates.containsKey(DataSourceType.CLOUD_BILLING_CUR)) {
            sourcesCrossed.add("AWS Billing CUR");
        }
        if (hasEc2) {
            idleServiceLabels.add("EC2");
            sourcesCrossed.add("Amazon EC2");
        }
        if (hasRds) {
            idleServiceLabels.add("RDS");
            sourcesCrossed.add("Amazon RDS");
        }
        if (idleServiceLabels.isEmpty()) {
            idleServiceLabels.add(en ? "Compute" : "Cómputo");
        }

        List<String> envs = idleRows.stream()
                .map(CorrelatedCloudRow::environment)
                .distinct()
                .toList();
        String envLabel = envs.isEmpty()
                ? (en ? "non-prod environments" : "entornos no productivos")
                : String.join("/", envs);

        List<String> instanceTypes = idleRows.stream()
                .map(CorrelatedCloudRow::resourceType)
                .filter(t -> t != null && !t.isBlank())
                .distinct()
                .limit(3)
                .toList();
        String typesLabel = instanceTypes.isEmpty()
                ? (en ? "oversized instances" : "instancias sobredimensionadas")
                : String.join(", ", instanceTypes);

        String serviceLabel = joinNatural(idleServiceLabels, en);
        List<String> recommendations = new ArrayList<>();
        if (hasEc2) {
            recommendations.add(en
                    ? "Schedule automatic EC2 off-hours shutdown (AWS Instance Scheduler 20:00–07:00 and weekends) and apply rightsizing to Graviton (`aws ec2 stop-instances`)."
                    : "Programar apagado automático en EC2 (AWS Instance Scheduler de 20:00 a 07:00 y fines de semana) y aplicar rightsizing hacia Graviton (`aws ec2 stop-instances`).");
        }
        if (hasRds) {
            recommendations.add(en
                    ? "Disable Multi-AZ on non-prod RDS instances, schedule off-hours stop (`aws rds stop-db-instance`) or migrate to Aurora Serverless v2."
                    : "Desactivar Multi-AZ en bases RDS no productivas, programar detención fuera de horario (`aws rds stop-db-instance`) o migrar a Aurora Serverless v2.");
        }
        if (recommendations.isEmpty()) {
            recommendations.add(en
                    ? "Apply rightsizing and scheduled start/stop automation in non-prod environments."
                    : "Aplicar rightsizing y programación de encendido/apagado automático en entornos no productivos.");
        }

        List<String> sqlServices = idleRows.stream()
                .map(CorrelatedCloudRow::service)
                .distinct()
                .map(s -> "'" + s.replace("'", "''") + "'")
                .toList();
        List<String> sqlEnvs = envs.stream()
                .map(e -> "'" + e.replace("'", "''") + "'")
                .toList();

        String evidenceSql = String.format("""
                SELECT service, environment, resource_type,
                       ROUND(SUM(cost_usd), 2) AS gasto_usd,
                       ROUND(SUM(estimated_waste_usd), 2) AS desperdicio_usd,
                       ROUND(AVG(avg_cpu_pct), 2) AS cpu_prom_pct
                FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
                WHERE service IN (%s) AND environment IN (%s)
                GROUP BY service, environment, resource_type
                ORDER BY desperdicio_usd DESC;""",
                String.join(", ", sqlServices),
                sqlEnvs.isEmpty() ? "'dev', 'staging'" : String.join(", ", sqlEnvs));

        Map<String, String> metrics = new LinkedHashMap<>();
        metrics.put(en ? "Affected resources" : "Recursos afectados", String.valueOf(idleRows.size()));
        metrics.put(en ? "Environments" : "Entornos", envLabel);
        metrics.put(en ? "Avg CPU" : "CPU promedio", String.format("%.1f%%", avgIdleCpu));
        metrics.put(en ? "Period waste" : "Desperdicio periodo", String.format("$%,.0f USD", idleWaste));
        metrics.put(en ? "Annual savings" : "Ahorro anual", String.format("$%,.0f USD", idleWaste * 12));

        String title = en
                ? String.format("%s in %s running 24/7 at %.1f%% CPU waste $%,.0f USD", serviceLabel, envLabel, avgIdleCpu, idleWaste)
                : String.format("%s en %s operando 24/7 al %.1f%% CPU desperdician $%,.0f USD", serviceLabel, envLabel, avgIdleCpu, idleWaste);
        String summary = en
                ? String.format("Detected %d %s resources in %s averaging %.1f%% CPU running 24/7 without auto-stop.", idleRows.size(), serviceLabel, envLabel, avgIdleCpu)
                : String.format("Se detectaron %d recursos de %s en %s con CPU promedio de %.1f%% operando 24/7 sin apagado automático.", idleRows.size(), serviceLabel, envLabel, avgIdleCpu);
        String rootCause = en
                ? String.format("Inventory and utilization telemetry show oversized %s types in %s billed overnight and weekends without auto-stop.", typesLabel, envLabel)
                : String.format("El inventario y métricas de utilización muestran tipos %s sobredimensionados en %s facturando madrugadas y fines de semana sin auto-stop.", typesLabel, envLabel);

        return new ExecutiveFinding(
                1,
                "CRITICO",
                title,
                summary,
                rootCause,
                String.join(" ", recommendations),
                round2(idleWaste),
                round2(idleWaste * 12.0),
                62.5,
                sourcesCrossed,
                evidenceSql,
                metrics);
    }

    private ExecutiveFinding buildNetBedrockFinding(
            double combinedAnomalyWaste,
            long anomalousDays,
            List<CorrelatedCloudRow> netRows,
            List<CorrelatedCloudRow> bedrockRows,
            long totalBedrockTokens,
            boolean en) {
        List<CorrelatedCloudRow> allRows = new ArrayList<>(netRows.size() + bedrockRows.size());
        allRows.addAll(netRows);
        allRows.addAll(bedrockRows);

        List<CorrelatedCloudRow> natRows = allRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("nat"))
                .toList();
        List<CorrelatedCloudRow> lambdaRows = allRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("lambda"))
                .toList();
        List<CorrelatedCloudRow> cwRows = allRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("cloudwatch"))
                .toList();
        List<CorrelatedCloudRow> brRows = allRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("bedrock"))
                .toList();
        List<CorrelatedCloudRow> curRows = allRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("billing"))
                .toList();

        List<String> affectedServices = new ArrayList<>();
        List<String> summaryParts = new ArrayList<>();
        List<String> causeParts = new ArrayList<>();
        List<String> recParts = new ArrayList<>();

        if (!natRows.isEmpty()) {
            affectedServices.add("NAT Gateway");
            summaryParts.add(en
                    ? natRows.size() + " NAT Gateway endpoints with high outbound traffic"
                    : natRows.size() + " enlaces NAT Gateway con alto tráfico saliente");
            causeParts.add(en
                    ? "outbound AWS traffic routed through NAT Gateway ($0.045/GB)"
                    : "tráfico saliente hacia servicios AWS pasando por NAT Gateway ($0.045/GB)");
            recParts.add(en
                    ? "Create a free Gateway VPC Endpoint for S3/DynamoDB (`aws ec2 create-vpc-endpoint`)."
                    : "Crear Gateway VPC Endpoint gratuito para S3/DynamoDB (`aws ec2 create-vpc-endpoint`).");
        }
        if (!lambdaRows.isEmpty()) {
            affectedServices.add("AWS Lambda");
            summaryParts.add(en
                    ? lambdaRows.size() + " Lambda functions with high error rates"
                    : lambdaRows.size() + " funciones Lambda con alta tasa de error");
            causeParts.add(en
                    ? "retry storms and recurring invocation failures in Lambda"
                    : "tormentas de reintentos y errores repetitivos en ejecuciones Lambda");
            recParts.add(en
                    ? "Configure a Dead Letter Queue (SQS DLQ), set `MaximumRetryAttempts=1` (`aws lambda put-function-event-invoke-config`), and tune memory/timeouts."
                    : "Configurar Dead Letter Queue (SQS DLQ), limitar `MaximumRetryAttempts=1` (`aws lambda put-function-event-invoke-config`) y ajustar memoria/timeout.");
        }
        if (!cwRows.isEmpty()) {
            affectedServices.add("CloudWatch");
            summaryParts.add(en
                    ? cwRows.size() + " CloudWatch Log groups without a retention policy"
                    : cwRows.size() + " grupos CloudWatch Logs sin política de retención");
            causeParts.add(en
                    ? "high-volume DEBUG log ingestion with never-expire retention"
                    : "ingesta masiva de logs en nivel DEBUG sin expiración configurada");
            recParts.add(en
                    ? "Set a 14-day retention policy on CloudWatch Logs (`aws logs put-retention-policy`) and switch log level to INFO/WARN."
                    : "Fijar retención de 14 días en CloudWatch Logs (`aws logs put-retention-policy`) y cambiar nivel de log a INFO/WARN.");
        }
        if (!brRows.isEmpty()) {
            affectedServices.add("Amazon Bedrock");
            List<String> models = brRows.stream()
                    .map(CorrelatedCloudRow::resourceType)
                    .filter(m -> m != null && !m.isBlank())
                    .distinct()
                    .limit(2)
                    .toList();
            String modelsLabel = models.isEmpty()
                    ? (en ? "premium models" : "modelos premium")
                    : String.join(", ", models);
            summaryParts.add(en
                    ? String.format("%,d tokens consumed on Amazon Bedrock", totalBedrockTokens)
                    : String.format("%,d tokens consumidos en Amazon Bedrock", totalBedrockTokens));
            causeParts.add(en
                    ? "heavy token usage on " + modelsLabel + " without caching or model routing"
                    : "consumo intensivo en " + modelsLabel + " sin caché ni enrutamiento");
            recParts.add(en
                    ? "Enable Model Routing to Claude 3.5 Haiku / Amazon Nova Lite for simple tasks and turn on Bedrock Prompt Caching."
                    : "Habilitar Model Routing hacia Claude 3.5 Haiku / Amazon Nova Lite para tareas simples y activar Prompt Caching en Bedrock.");
        }
        if (!curRows.isEmpty()) {
            affectedServices.add("AWS Billing CUR");
            summaryParts.add(en
                    ? curRows.size() + " CUR billing lines with abnormal spend spikes"
                    : curRows.size() + " líneas de facturación CUR con desviación de consumo");
            causeParts.add(en
                    ? "anomalous transfer or consolidated usage spikes flagged in CUR"
                    : "picos de transferencia o cargos consolidados anómalos detectados en el CUR");
            recParts.add(en
                    ? "Enforce Cost Allocation Tags and configure early AWS Budgets alerts on spiking accounts."
                    : "Activar Cost Allocation Tags y alertas tempranas en AWS Budgets sobre las cuentas con desviación.");
        }

        String servicesText = joinNatural(affectedServices, en);
        String summaryText = en
                ? String.format("Identified %s%s.",
                        anomalousDays > 0 ? anomalousDays + " anomalous days and " : "",
                        joinNatural(summaryParts, true))
                : String.format("Se identificaron %s%s.",
                        anomalousDays > 0 ? anomalousDays + " días anómalos y " : "",
                        joinNatural(summaryParts, false));
        String rootCauseText = (en ? "Detected root causes: " : "Causas detectadas: ") + joinNatural(causeParts, en) + ".";
        String recText = String.join(" ", recParts);

        List<String> sqlServices = allRows.stream()
                .map(CorrelatedCloudRow::service)
                .distinct()
                .map(s -> "'" + s.replace("'", "''") + "'")
                .toList();

        String evidenceSql = String.format("""
                SELECT date, service, resource_id,
                       ROUND(SUM(cost_usd), 2) AS gasto_usd,
                       ROUND(SUM(estimated_waste_usd), 2) AS fuga_usd
                FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
                WHERE service IN (%s)
                GROUP BY date, service, resource_id
                ORDER BY fuga_usd DESC LIMIT 20;""",
                String.join(", ", sqlServices));

        Map<String, String> metrics = new LinkedHashMap<>();
        if (anomalousDays > 0) {
            metrics.put(en ? "Anomalous days" : "Días anómalos", String.valueOf(anomalousDays));
        }
        metrics.put(en ? "Affected resources" : "Recursos afectados", String.valueOf(allRows.size()));
        if (!brRows.isEmpty() && totalBedrockTokens > 0) {
            metrics.put(en ? "Bedrock tokens" : "Tokens Bedrock", String.format("%,d", totalBedrockTokens));
        }
        metrics.put(en ? "Estimated leak" : "Fuga estimada", String.format("$%,.0f USD", combinedAnomalyWaste));

        String title = en
                ? String.format("Anomalies in %s cause $%,.0f USD in cloud waste", servicesText, combinedAnomalyWaste)
                : String.format("Anomalías en %s generan $%,.0f USD de fuga", servicesText, combinedAnomalyWaste);

        return new ExecutiveFinding(
                2,
                "ALTO",
                title,
                summaryText,
                rootCauseText,
                recText,
                combinedAnomalyWaste,
                round2(combinedAnomalyWaste * 12.0),
                48.4,
                affectedServices,
                evidenceSql,
                metrics);
    }

    private ExecutiveFinding buildZombieUntaggedFinding(
            RadarKpis kpis,
            double zombieWaste,
            List<CorrelatedCloudRow> zombieRows,
            WorkspaceState state,
            boolean en) {
        List<CorrelatedCloudRow> ebsRows = zombieRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("ebs"))
                .toList();
        List<CorrelatedCloudRow> elbRows = zombieRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("elb"))
                .toList();
        List<CorrelatedCloudRow> s3Rows = zombieRows.stream()
                .filter(r -> r.service().toLowerCase(Locale.ROOT).contains("s3"))
                .toList();
        boolean hasUntagged = kpis.untaggedSpendUsd() > 0.0;

        List<String> titleParts = new ArrayList<>();
        List<String> summaryParts = new ArrayList<>();
        List<String> causeParts = new ArrayList<>();
        List<String> recParts = new ArrayList<>();
        List<String> sourcesCrossed = new ArrayList<>();

        if (!ebsRows.isEmpty()) {
            sourcesCrossed.add("Amazon EBS");
            titleParts.add(en ? "orphan EBS volumes" : "volúmenes EBS huérfanos");
            summaryParts.add(ebsRows.size() + (en ? " unattached EBS volumes" : " volúmenes EBS unattached"));
            causeParts.add(en ? "EBS volumes retained after EC2 termination" : "volúmenes EBS conservados tras terminar instancias EC2");
            recParts.add(en
                    ? "Take a snapshot and delete `available` EBS volumes (`aws ec2 delete-volume`), migrating active disks to `gp3`."
                    : "Tomar snapshot de respaldo y eliminar volúmenes EBS `available` (`aws ec2 delete-volume`), migrando discos activos a `gp3`.");
        }
        if (!elbRows.isEmpty()) {
            sourcesCrossed.add("ELB & EIP");
            titleParts.add(en ? "idle ELB load balancers" : "balanceadores ELB sin tráfico");
            summaryParts.add(elbRows.size() + (en ? " idle ELB/EIP resources" : " balanceadores ELB/EIP ociosos"));
            causeParts.add(en ? "load balancers with zero requests or unassociated Elastic IPs" : "balanceadores con cero requests o direcciones IP elásticas sin asociar");
            recParts.add(en
                    ? "Remove load balancers without active targets and release unassociated Elastic IPs (`aws ec2 describe-addresses`)."
                    : "Eliminar balanceadores sin targets activos y liberar Elastic IPs sin asociación (`aws ec2 describe-addresses`).");
        }
        if (!s3Rows.isEmpty()) {
            sourcesCrossed.add("Amazon S3");
            titleParts.add(en ? "S3 buckets without Lifecycle" : "buckets S3 sin Lifecycle");
            summaryParts.add(s3Rows.size() + (en ? " S3 Standard buckets without tier transition" : " buckets S3 en clase Standard sin transición"));
            causeParts.add(en ? "cold data kept in S3 Standard with no lifecycle rules" : "datos fríos almacenados en S3 Standard sin reglas de ciclo de vida");
            recParts.add(en
                    ? "Enable S3 Intelligent-Tiering or Lifecycle rules toward Standard-IA/Glacier (`aws s3api put-bucket-lifecycle-configuration`)."
                    : "Activar S3 Intelligent-Tiering o políticas Lifecycle hacia Standard-IA/Glacier (`aws s3api put-bucket-lifecycle-configuration`).");
        }
        if (hasUntagged) {
            if (state.aggregates.containsKey(DataSourceType.CLOUD_BILLING_CUR)) {
                sourcesCrossed.add("AWS Billing CUR");
            }
            summaryParts.add(String.format(en ? "$%,.0f USD missing Owner tag" : "$%,.0f USD sin etiqueta Owner", kpis.untaggedSpendUsd()));
            causeParts.add(en ? "provisioning without mandatory Owner/CostCenter tags" : "aprovisionamiento sin etiquetas obligatorias Owner/CostCenter");
            recParts.add(en
                    ? "Enforce the `Owner` tag via AWS Organizations Tag Policies or AWS Config (`aws resourcegroupstaggingapi get-resources`)."
                    : "Exigir tag `Owner` mediante AWS Organizations Tag Policies o AWS Config (`aws resourcegroupstaggingapi get-resources`).");
        }

        if (sourcesCrossed.isEmpty()) {
            sourcesCrossed.add(en ? "Cloud Resources" : "Recursos Cloud");
        }

        String title;
        if (!titleParts.isEmpty() && hasUntagged) {
            String cap = capitalizeFirst(joinNatural(titleParts, en));
            title = en
                    ? String.format("%s and $%,.0f USD untagged spend waste $%,.0f USD", cap, kpis.untaggedSpendUsd(), zombieWaste)
                    : String.format("%s y $%,.0f USD sin etiqueta Owner desperdician $%,.0f USD", cap, kpis.untaggedSpendUsd(), zombieWaste);
        } else if (!titleParts.isEmpty()) {
            title = en
                    ? String.format("%s waste $%,.0f USD", capitalizeFirst(joinNatural(titleParts, true)), zombieWaste)
                    : String.format("%s desperdician $%,.0f USD", capitalizeFirst(joinNatural(titleParts, false)), zombieWaste);
        } else {
            title = en
                    ? String.format("Untagged spend ($%,.0f USD) creates $%,.0f USD FinOps governance risk", kpis.untaggedSpendUsd(), zombieWaste)
                    : String.format("Gasto sin etiqueta Owner ($%,.0f USD) genera $%,.0f USD de riesgo FinOps", kpis.untaggedSpendUsd(), zombieWaste);
        }

        String executiveSummary = en
                ? String.format("Detected %s, totaling $%,.0f USD in period waste.", joinNatural(summaryParts, true), zombieWaste)
                : String.format("Se detectaron %s, acumulando $%,.0f USD de desperdicio en el periodo.", joinNatural(summaryParts, false), zombieWaste);
        String rootCause = (en ? "Detected root causes: " : "Causas detectadas: ") + joinNatural(causeParts, en) + ".";
        String recommendation = String.join(" ", recParts);

        List<String> whereClauses = new ArrayList<>();
        if (!ebsRows.isEmpty() || !elbRows.isEmpty()) {
            whereClauses.add("state IN ('unattached', 'unused')");
        }
        if (!s3Rows.isEmpty()) {
            whereClauses.add("(service LIKE '%S3%' AND resource_type LIKE '%NoLifecycle%')");
        }
        if (hasUntagged) {
            whereClauses.add("owner_tag = 'untagged'");
        }
        String whereSql = whereClauses.isEmpty()
                ? "estimated_waste_usd > 0"
                : String.join(" OR ", whereClauses);

        String evidenceSql = String.format("""
                SELECT service, state, owner_tag,
                       COUNT(*) AS registros,
                       ROUND(SUM(cost_usd), 2) AS gasto_usd,
                       ROUND(SUM(estimated_waste_usd), 2) AS desperdicio_usd
                FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
                WHERE %s
                GROUP BY service, state, owner_tag
                ORDER BY desperdicio_usd DESC;""", whereSql);

        Map<String, String> metrics = new LinkedHashMap<>();
        metrics.put(en ? "Detected resources" : "Recursos detectados", String.valueOf(zombieRows.size()));
        if (hasUntagged) {
            metrics.put(en ? "Untagged spend" : "Gasto sin etiqueta", String.format("$%,.0f USD", kpis.untaggedSpendUsd()));
        }
        metrics.put(en ? "Period waste" : "Desperdicio periodo", String.format("$%,.0f USD", zombieWaste));
        metrics.put(en ? "Correlated sources" : "Fuentes cruzadas", String.valueOf(state.aggregates.size()));

        return new ExecutiveFinding(
                3,
                "ALTO",
                title,
                executiveSummary,
                rootCause,
                recommendation,
                round2(zombieWaste),
                round2(zombieWaste * 12.0),
                35.0,
                sourcesCrossed,
                evidenceSql,
                metrics);
    }

    private static String joinNatural(List<String> items, boolean en) {
        if (items == null || items.isEmpty()) {
            return "";
        }
        if (items.size() == 1) {
            return items.get(0);
        }
        String conj = en ? " and " : " y ";
        if (items.size() == 2) {
            return items.get(0) + conj + items.get(1);
        }
        return String.join(", ", items.subList(0, items.size() - 1)) + conj + items.get(items.size() - 1);
    }

    private static String capitalizeFirst(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        return value.substring(0, 1).toUpperCase(Locale.ROOT) + value.substring(1);
    }

    private String buildStatisticalSummary(
            RadarKpis kpis,
            List<CorrelatedCloudRow> topRows,
            List<Map<String, String>> athenaRows) {
        StringBuilder sb = new StringBuilder();
        sb.append(String.format(
                "Gasto Cloud Total: $%.2f USD | Desperdicio: $%.2f USD (%.1f%%) | Ahorro Anual: $%.2f USD | Sin Etiqueta: $%.2f USD | Registros: %d | Anomalias: %d%n",
                kpis.totalCloudSpendUsd(),
                kpis.estimatedWasteUsd(),
                kpis.wastePercentage(),
                kpis.annualizedSavingsUsd(),
                kpis.untaggedSpendUsd(),
                kpis.totalRecordsAnalyzed(),
                kpis.anomaliesDetectedCount()));

        topRows.stream().filter(CorrelatedCloudRow::anomalous).limit(8).forEach(r ->
                sb.append(String.format(
                        "- %s [%s/%s] %s (%s): Costo=$%.2f, Fuga=$%.2f, CPU=%.1f%%, Idle=%dh, Tokens=%d | %s%n",
                        r.resourceId(), r.service(), r.environment(), r.resourceType(), r.ownerTag(),
                        r.totalCostUsd(), r.estimatedWasteUsd(), r.avgCpuPct(), r.idleHours(), r.tokensUsed(),
                        r.anomalyReason())));

        if (!athenaRows.isEmpty()) {
            sb.append("Athena summary rows: ").append(athenaRows.size()).append('\n');
        }
        return sb.toString();
    }

    private boolean pushTempFileToS3(String key, String contentType, Path tempFile) {
        try {
            PutObjectRequest req = PutObjectRequest.builder()
                    .bucket(s3Properties.getBucket())
                    .key(key)
                    .contentType(contentType != null ? contentType : "text/csv")
                    .build();
            s3Client.putObject(req, RequestBody.fromFile(tempFile));
            return true;
        } catch (SdkException ex) {
            log.warn("No se pudo subir {} a S3 ({}), continuando con motor streaming local: {}",
                    key, s3Properties.getBucket(), ex.getMessage());
            return false;
        }
    }

    private void pushCuratedRowsToS3IfEnabled(String analysisId, List<CorrelatedCloudRow> rows) {
        if (!radarProperties.isS3IngestionEnabled()) {
            return;
        }
        try {
            StringBuilder ndjson = new StringBuilder();
            for (CorrelatedCloudRow row : rows) {
                ndjson.append(objectMapper.writeValueAsString(row)).append('\n');
            }
            byte[] payload = ndjson.toString().getBytes(StandardCharsets.UTF_8);
            String key = "curated/analisis/" + analysisId + ".jsonl";
            PutObjectRequest req = PutObjectRequest.builder()
                    .bucket(s3Properties.getBucket())
                    .key(key)
                    .contentType("application/x-ndjson")
                    .contentLength((long) payload.length)
                    .build();
            s3Client.putObject(req, RequestBody.fromBytes(payload));
        } catch (Exception ex) {
            log.warn("No se pudo guardar resultado curado en S3: {}", ex.getMessage());
        }
    }

    private List<SourceUploadSummary> buildSourceSummaries(WorkspaceState state) {
        List<SourceUploadSummary> list = new ArrayList<>();
        for (DataSourceType type : DataSourceType.values()) {
            SourceUploadSummary existing = state.summaries.get(type);
            if (existing != null) {
                list.add(existing);
            } else {
                list.add(new SourceUploadSummary(
                        type,
                        type.getDisplayName(),
                        type.getServiceName(),
                        null,
                        null,
                        false,
                        0L,
                        "Pendiente de carga",
                        null));
            }
        }
        return list;
    }

    private AwsPipelineStatus buildAwsStatus() {
        boolean s3 = radarProperties.isS3IngestionEnabled();
        boolean athena = athenaQueryService.isAthenaConfigured();
        boolean bedrock = bedrockInsightsService.isBedrockEnabled();
        String label = (s3 || athena || bedrock)
                ? "Pipeline Híbrido FinOps AWS ("
                        + (s3 ? "S3 " : "")
                        + (athena ? "+ Athena " : "")
                        + (bedrock ? "+ Bedrock" : "")
                        + ")"
                : "Motor Streaming FinOps Local (Listo para AWS)";
        return new AwsPipelineStatus(
                s3,
                s3Properties.getBucket(),
                athena,
                radarProperties.getAthena().getDatabase(),
                bedrock,
                radarProperties.getBedrock().getModelId(),
                label.trim());
    }

    private String resolveEngineLabel(WorkspaceState state, boolean usedAthena, boolean usedBedrock) {
        boolean usedS3 = state.summaries.values().stream().anyMatch(SourceUploadSummary::storedInS3);
        List<String> parts = new ArrayList<>();
        parts.add(usedS3 ? "Amazon S3" : "Streaming Local");
        parts.add(usedAthena ? "Amazon Athena SQL" : "Motor FinOps Multi-Fuente");
        parts.add(usedBedrock ? "Amazon Bedrock" : "Síntesis FinOps Automática");
        return String.join(" • ", parts);
    }

    private WorkspaceState getOrCreateWorkspace(String workspaceId) {
        String key = (workspaceId == null || workspaceId.isBlank()) ? "default" : workspaceId.trim();
        return workspaces.computeIfAbsent(key, ignored -> new WorkspaceState());
    }

    private static double computeMedian(double[] values) {
        if (values.length == 0) {
            return 0.0;
        }
        double[] copy = values.clone();
        Arrays.sort(copy);
        int mid = copy.length / 2;
        if (copy.length % 2 == 0) {
            return (copy[mid - 1] + copy[mid]) / 2.0;
        }
        return copy[mid];
    }

    private static String sanitizeFileName(String original) {
        if (original == null || original.isBlank()) {
            return "dataset.csv";
        }
        return original.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static class WorkspaceState {
        final Map<DataSourceType, SourceAggregate> aggregates = new ConcurrentHashMap<>();
        final Map<DataSourceType, SourceUploadSummary> summaries = new ConcurrentHashMap<>();
        RadarAnalysisResponse latestAnalysis;
    }

    private static class MergedMetrics {
        long totalRecords = 0L;
        double totalCostUsd = 0.0;
        double untaggedSpendUsd = 0.0;
        final Map<String, DailyAgg> daily = new TreeMap<>();
        final Map<String, ServiceEnvAgg> serviceEnv = new LinkedHashMap<>();
        final Map<String, ResourceAgg> resources = new LinkedHashMap<>();
    }

    private static class SourceAggregate {
        final DataSourceType sourceType;
        long recordCount = 0L;
        double totalCostUsd = 0.0;
        double untaggedSpendUsd = 0.0;
        final Map<String, DailyAgg> daily = new TreeMap<>();
        final Map<String, ServiceEnvAgg> serviceEnv = new HashMap<>();
        final Map<String, ResourceAgg> resources = new HashMap<>();

        SourceAggregate(DataSourceType sourceType) {
            this.sourceType = sourceType;
        }

        void accept(CloudUsageRecord r) {
            recordCount++;
            totalCostUsd += r.costUsd();
            if ("untagged".equalsIgnoreCase(r.ownerTag())) {
                untaggedSpendUsd += r.costUsd();
            }

            daily.computeIfAbsent(r.date(), ignored -> new DailyAgg()).add(r.costUsd());

            String seKey = r.service() + "|" + r.environment();
            serviceEnv.computeIfAbsent(seKey, ignored -> new ServiceEnvAgg(r.service(), r.environment()))
                    .add(r);

            String resKey = r.service() + "|" + r.environment() + "|" + r.resourceId();
            ResourceAgg resAgg = resources.get(resKey);
            if (resAgg == null) {
                if (resources.size() < MAX_RESOURCE_BUCKETS_PER_SOURCE) {
                    resAgg = new ResourceAgg(
                            r.date(), r.accountId(), r.region(), r.environment(),
                            r.service(), r.resourceId(), r.resourceType(), r.ownerTag(), r.state());
                    resources.put(resKey, resAgg);
                } else {
                    String overflowKey = r.service() + "|" + r.environment() + "|overflow";
                    resAgg = resources.computeIfAbsent(overflowKey, ignored -> new ResourceAgg(
                            r.date(), r.accountId(), r.region(), r.environment(),
                            r.service(), r.service().toLowerCase(Locale.ROOT) + "-aggregated",
                            r.resourceType(), r.ownerTag(), r.state()));
                }
            }
            resAgg.add(r);
        }
    }

    private static class DailyAgg {
        double costUsd = 0.0;

        void add(double cost) {
            costUsd += cost;
        }

        void merge(DailyAgg other) {
            costUsd += other.costUsd;
        }
    }

    private static class ServiceEnvAgg {
        final String service;
        final String environment;
        double costUsd = 0.0;
        double cpuSum = 0.0;
        long cpuSamples = 0L;

        ServiceEnvAgg(String service, String environment) {
            this.service = service;
            this.environment = environment;
        }

        void add(CloudUsageRecord r) {
            costUsd += r.costUsd();
            if (r.avgCpuPct() > 0) {
                cpuSum += r.avgCpuPct();
                cpuSamples++;
            }
        }

        void merge(ServiceEnvAgg other) {
            costUsd += other.costUsd;
            cpuSum += other.cpuSum;
            cpuSamples += other.cpuSamples;
        }
    }

    private static class ResourceAgg {
        String latestDate;
        final String accountId;
        final String region;
        final String environment;
        final String service;
        final String resourceId;
        final String resourceType;
        final String ownerTag;
        final String state;
        double costUsd = 0.0;
        double cpuSum = 0.0;
        long cpuSamples = 0L;
        double networkGbSum = 0.0;
        long requestsSum = 0L;
        double errorRateSum = 0.0;
        long idleHoursSum = 0L;
        long tokensSum = 0L;
        int samples = 0;

        ResourceAgg(
                String latestDate,
                String accountId,
                String region,
                String environment,
                String service,
                String resourceId,
                String resourceType,
                String ownerTag,
                String state) {
            this.latestDate = latestDate;
            this.accountId = accountId;
            this.region = region;
            this.environment = environment;
            this.service = service;
            this.resourceId = resourceId;
            this.resourceType = resourceType;
            this.ownerTag = ownerTag;
            this.state = state;
        }

        void add(CloudUsageRecord r) {
            if (r.date().compareTo(latestDate) > 0) {
                latestDate = r.date();
            }
            costUsd += r.costUsd();
            if (r.avgCpuPct() > 0) {
                cpuSum += r.avgCpuPct();
                cpuSamples++;
            }
            networkGbSum += r.networkGbOut();
            requestsSum += r.requestsCount();
            errorRateSum += r.errorRatePct();
            idleHoursSum += r.idleHours();
            tokensSum += r.tokensUsed();
            samples++;
        }

        void merge(ResourceAgg other) {
            if (other.latestDate.compareTo(latestDate) > 0) {
                latestDate = other.latestDate;
            }
            costUsd += other.costUsd;
            cpuSum += other.cpuSum;
            cpuSamples += other.cpuSamples;
            networkGbSum += other.networkGbSum;
            requestsSum += other.requestsSum;
            errorRateSum += other.errorRateSum;
            idleHoursSum += other.idleHoursSum;
            tokensSum += other.tokensSum;
            samples += other.samples;
        }
    }
}
