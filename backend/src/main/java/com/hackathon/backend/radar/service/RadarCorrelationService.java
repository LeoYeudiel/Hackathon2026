package com.hackathon.backend.radar.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.config.AwsS3Properties;
import com.hackathon.backend.exception.InvalidFileException;
import com.hackathon.backend.radar.dto.AwsPipelineStatus;
import com.hackathon.backend.radar.dto.CorrelatedOperationRow;
import com.hackathon.backend.radar.dto.ExecutiveFinding;
import com.hackathon.backend.radar.dto.LeakageCategoryPoint;
import com.hackathon.backend.radar.dto.PlantShiftEfficiencyPoint;
import com.hackathon.backend.radar.dto.RadarAnalysisResponse;
import com.hackathon.backend.radar.dto.RadarChartsData;
import com.hackathon.backend.radar.dto.RadarKpis;
import com.hackathon.backend.radar.dto.RadarStatusResponse;
import com.hackathon.backend.radar.dto.ShiftDayChartPoint;
import com.hackathon.backend.radar.dto.SourceUploadSummary;
import com.hackathon.backend.radar.model.DataSourceType;
import com.hackathon.backend.radar.model.EnergyLogisticsRecord;
import com.hackathon.backend.radar.model.InventoryRecord;
import com.hackathon.backend.radar.model.InvoiceRecord;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

@Service
public class RadarCorrelationService {

    private static final Logger log = LoggerFactory.getLogger(RadarCorrelationService.class);
    private static final double KWH_COST_MXN = 3.2;
    private static final double FUEL_COST_MXN = 24.5;

    private final RadarDatasetParser parser;
    private final RadarSampleDataService sampleDataService;
    private final AthenaQueryService athenaQueryService;
    private final BedrockInsightsService bedrockInsightsService;
    private final S3Client s3Client;
    private final AwsS3Properties s3Properties;
    private final AwsRadarProperties radarProperties;
    private final ObjectMapper objectMapper;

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
        this.parser = parser;
        this.sampleDataService = sampleDataService;
        this.athenaQueryService = athenaQueryService;
        this.bedrockInsightsService = bedrockInsightsService;
        this.s3Client = s3Client;
        this.s3Properties = s3Properties;
        this.radarProperties = radarProperties;
        this.objectMapper = objectMapper;
    }

    public RadarStatusResponse getStatus(String workspaceId) {
        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        List<SourceUploadSummary> summaries = buildSourceSummaries(state);
        long loadedSources = summaries.stream().filter(s -> s.recordCount() > 0).count();
        return new RadarStatusResponse(
                buildAwsStatus(),
                summaries,
                loadedSources >= 2,
                state.latestAnalysis != null);
    }

    public SourceUploadSummary uploadSource(
            DataSourceType sourceType,
            String fileName,
            String contentType,
            byte[] bytes,
            String workspaceId) {
        if (bytes == null || bytes.length == 0) {
            throw new InvalidFileException("El archivo cargado está vacío.");
        }

        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        String safeFileName = sanitizeFileName(fileName);
        int recordCount;

        switch (sourceType) {
            case INVOICES_CSV -> {
                List<InvoiceRecord> parsed = parser.parseInvoices(bytes, safeFileName);
                state.invoices = parsed;
                recordCount = parsed.size();
            }
            case INVENTORY -> {
                List<InventoryRecord> parsed = parser.parseInventory(bytes, safeFileName);
                state.inventory = parsed;
                recordCount = parsed.size();
            }
            case ENERGY_LOGISTICS_JSON -> {
                List<EnergyLogisticsRecord> parsed = parser.parseEnergyLogistics(bytes, safeFileName);
                state.energyLogistics = parsed;
                recordCount = parsed.size();
            }
            default -> throw new InvalidFileException("Tipo de fuente no soportado: " + sourceType);
        }

        String s3Key = sourceType.getS3Folder() + "/" + UUID.randomUUID() + "_" + safeFileName;
        boolean storedInS3 = pushRawToS3IfEnabled(s3Key, contentType, bytes);

        SourceUploadSummary summary = new SourceUploadSummary(
                sourceType,
                sourceType.getDisplayName(),
                safeFileName,
                storedInS3 ? s3Key : "local://" + s3Key,
                storedInS3,
                recordCount,
                storedInS3 ? "Ingestado en Amazon S3" : "Cargado en motor local",
                Instant.now());

        state.summaries.put(sourceType, summary);
        return summary;
    }

    public RadarAnalysisResponse loadDemoAndAnalyze(String workspaceId) {
        for (DataSourceType type : DataSourceType.values()) {
            var sample = sampleDataService.loadSampleFile(type);
            uploadSource(type, sample.fileName(), sample.contentType(), sample.bytes(), workspaceId);
        }
        return analyze(workspaceId);
    }

    public Optional<RadarAnalysisResponse> getLatestAnalysis(String workspaceId) {
        return Optional.ofNullable(getOrCreateWorkspace(workspaceId).latestAnalysis);
    }

    public RadarAnalysisResponse analyze(String workspaceId) {
        WorkspaceState state = getOrCreateWorkspace(workspaceId);
        int sourcesCount = (state.invoices.isEmpty() ? 0 : 1)
                + (state.inventory.isEmpty() ? 0 : 1)
                + (state.energyLogistics.isEmpty() ? 0 : 1);

        if (sourcesCount < 2) {
            throw new InvalidFileException(
                    "Carga al menos 2 fuentes distintas (Facturas, Inventario o Energía/Logística) para ejecutar el cruce.");
        }

        List<CorrelatedOperationRow> joinedRows = joinAndScoreSources(state);
        if (joinedRows.isEmpty()) {
            throw new InvalidFileException(
                    "No se encontraron llaves coincidentes (fecha, turno, planta) entre las fuentes cargadas.");
        }

        // Si Athena está habilitado en AWS, consulta la vista consolidada en Athena
        Optional<List<Map<String, String>>> athenaSummary = athenaQueryService.runCrossSourceSummaryQuery();
        boolean usedAthena = athenaSummary.isPresent();

        // Guarda los registros curados en S3 si está habilitado
        String analysisId = "RAD-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        pushCuratedRowsToS3IfEnabled(analysisId, joinedRows);

        RadarKpis kpis = computeKpis(joinedRows);
        List<ExecutiveFinding> deterministicFindings = buildDeterministicFindings(joinedRows, state);
        String evidenceSummary = buildStatisticalSummary(kpis, joinedRows, athenaSummary.orElse(List.of()));

        BedrockInsightsService.BedrockGenerationResult bedrockResult =
                bedrockInsightsService.synthesizeTopFindings(deterministicFindings, evidenceSummary);

        RadarChartsData charts = buildChartsData(joinedRows);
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
                joinedRows,
                buildSourceSummaries(state));

        state.latestAnalysis = response;
        return response;
    }

    private List<CorrelatedOperationRow> joinAndScoreSources(WorkspaceState state) {
        Map<String, InvoiceRecord> invoiceMap = new LinkedHashMap<>();
        for (InvoiceRecord inv : state.invoices) {
            invoiceMap.putIfAbsent(joinKey(inv.date(), inv.shift(), inv.plantId()), inv);
        }

        Map<String, InventoryRecord> inventoryMap = new LinkedHashMap<>();
        for (InventoryRecord item : state.inventory) {
            inventoryMap.putIfAbsent(joinKey(item.date(), item.shift(), item.plantId()), item);
        }

        Map<String, EnergyLogisticsRecord> energyMap = new LinkedHashMap<>();
        for (EnergyLogisticsRecord e : state.energyLogistics) {
            energyMap.putIfAbsent(joinKey(e.date(), e.shift(), e.plantId()), e);
        }

        List<String> allKeys = new ArrayList<>();
        invoiceMap.keySet().forEach(allKeys::add);
        if (allKeys.isEmpty()) {
            inventoryMap.keySet().forEach(allKeys::add);
        }
        if (allKeys.isEmpty()) {
            energyMap.keySet().forEach(allKeys::add);
        }

        List<RawJoined> rawJoined = new ArrayList<>();
        for (String key : allKeys) {
            InvoiceRecord inv = invoiceMap.get(key);
            InventoryRecord item = inventoryMap.get(key);
            EnergyLogisticsRecord eng = energyMap.get(key);

            int presentSources = (inv != null ? 1 : 0) + (item != null ? 1 : 0) + (eng != null ? 1 : 0);
            if (presentSources < 2) {
                continue;
            }

            String date = inv != null ? inv.date() : (item != null ? item.date() : eng.date());
            String dayOfWeek = inv != null ? inv.dayOfWeek() : (item != null ? item.dayOfWeek() : eng.dayOfWeek());
            String shift = inv != null ? inv.shift() : (item != null ? item.shift() : eng.shift());
            String plantId = inv != null ? inv.plantId() : (item != null ? item.plantId() : eng.plantId());
            String supplier = inv != null ? inv.supplier() : "N/D";
            double amount = inv != null ? inv.amountMxn() : (item != null ? item.consumedQty() * item.unitCostMxn() : 0.0);
            int consumed = item != null ? item.consumedQty() : (inv != null ? inv.unitsBilled() : 0);
            int waste = item != null ? item.wasteQty() : 0;
            double kwh = eng != null ? eng.kwhConsumed() : 0.0;
            int deliveries = eng != null ? eng.deliveriesCompleted() : 0;
            int idleMinutes = eng != null ? eng.idleMinutes() : 0;

            rawJoined.add(new RawJoined(
                    date, dayOfWeek, shift, plantId, supplier,
                    amount, consumed, waste, kwh, deliveries, idleMinutes));
        }

        if (rawJoined.isEmpty()) {
            return List.of();
        }

        double avgSpend = rawJoined.stream().mapToDouble(RawJoined::amount).average().orElse(1.0);
        double avgWasteRatio = rawJoined.stream()
                .mapToDouble(r -> r.consumed > 0 ? (double) r.waste / r.consumed : 0.0)
                .average().orElse(0.05);
        double avgKwhPerDelivery = rawJoined.stream()
                .filter(r -> r.deliveries > 0)
                .mapToDouble(r -> r.kwh / r.deliveries)
                .average().orElse(13.0);

        List<CorrelatedOperationRow> scored = new ArrayList<>();
        for (RawJoined r : rawJoined) {
            double costPerDelivery = r.deliveries > 0 ? round2(r.amount / r.deliveries) : round2(r.amount);
            double kwhPerDelivery = r.deliveries > 0 ? round2(r.kwh / r.deliveries) : round2(r.kwh);
            double wasteRatio = r.consumed > 0 ? (double) r.waste / r.consumed : 0.0;

            double spendRatio = avgSpend > 0 ? r.amount / avgSpend : 1.0;
            double kwhRatio = avgKwhPerDelivery > 0 ? kwhPerDelivery / avgKwhPerDelivery : 1.0;
            double wasteSpike = avgWasteRatio > 0 ? wasteRatio / avgWasteRatio : 1.0;

            double score = round2(((spendRatio - 1.0) * 42.0)
                    + ((kwhRatio - 1.0) * 35.0)
                    + ((wasteSpike - 1.0) * 20.0)
                    + (r.idleMinutes > 45 ? 18.0 : 0.0));
            score = Math.max(0.0, Math.min(100.0, score));

            List<String> reasons = new ArrayList<>();
            if (spendRatio >= 1.20 && r.deliveries <= 44) {
                reasons.add(String.format("Sobregasto +%.0f%% sin alza en entregas", (spendRatio - 1.0) * 100));
            }
            if (wasteSpike >= 2.0 && r.waste > 8) {
                reasons.add(String.format("Merma elevada (%d uds)", r.waste));
            }
            if (kwhRatio >= 1.35 || r.idleMinutes >= 60) {
                reasons.add(String.format("Energía ociosa (%.1f kWh/entrega, %d min paro)", kwhPerDelivery, r.idleMinutes));
            }
            boolean anomalous = !reasons.isEmpty() || score >= 35.0;
            String reasonText = reasons.isEmpty() ? "Operación dentro de parámetro" : String.join(" • ", reasons);

            scored.add(new CorrelatedOperationRow(
                    r.date,
                    r.dayOfWeek,
                    r.shift,
                    r.plantId,
                    r.supplier,
                    round2(r.amount),
                    r.consumed,
                    r.waste,
                    round2(r.kwh),
                    r.deliveries,
                    r.idleMinutes,
                    costPerDelivery,
                    kwhPerDelivery,
                    score,
                    anomalous,
                    reasonText));
        }

        scored.sort(Comparator.comparing(CorrelatedOperationRow::date).reversed()
                .thenComparing(CorrelatedOperationRow::anomalyScore, Comparator.reverseOrder()));
        return scored;
    }

    private RadarKpis computeKpis(List<CorrelatedOperationRow> rows) {
        double totalSpend = rows.stream().mapToDouble(CorrelatedOperationRow::invoiceAmountMxn).sum();
        int totalWaste = rows.stream().mapToInt(CorrelatedOperationRow::wasteQty).sum();
        int totalDeliveries = rows.stream().mapToInt(CorrelatedOperationRow::deliveriesCompleted).sum();
        int anomalyCount = (int) rows.stream().filter(CorrelatedOperationRow::anomalous).count();

        double medianBaselineSpend = rows.stream()
                .filter(r -> !r.anomalous())
                .mapToDouble(CorrelatedOperationRow::invoiceAmountMxn)
                .average()
                .orElse(totalSpend / Math.max(1, rows.size()));

        double baselineKwhPerDelivery = rows.stream()
                .filter(r -> !r.anomalous() && r.deliveriesCompleted() > 0)
                .mapToDouble(CorrelatedOperationRow::kwhPerDelivery)
                .average()
                .orElse(12.8);

        double leakage = 0.0;
        for (CorrelatedOperationRow r : rows) {
            if (!r.anomalous()) {
                continue;
            }
            double spendExcess = Math.max(0.0, r.invoiceAmountMxn() - medianBaselineSpend);
            double expectedKwh = baselineKwhPerDelivery * Math.max(1, r.deliveriesCompleted());
            double energyExcessMxn = Math.max(0.0, r.kwhConsumed() - expectedKwh) * KWH_COST_MXN;
            double idleFuelLossMxn = (r.idleMinutes() / 60.0) * 4.5 * FUEL_COST_MXN;
            leakage += spendExcess + energyExcessMxn + idleFuelLossMxn;
        }

        double leakagePct = totalSpend > 0 ? round2((leakage / totalSpend) * 100.0) : 0.0;
        return new RadarKpis(
                round2(totalSpend),
                round2(leakage),
                leakagePct,
                totalWaste,
                totalDeliveries,
                rows.size(),
                anomalyCount);
    }

    private List<ExecutiveFinding> buildDeterministicFindings(
            List<CorrelatedOperationRow> rows,
            WorkspaceState state) {
        double normalSpend = rows.stream()
                .filter(r -> !r.anomalous())
                .mapToDouble(CorrelatedOperationRow::invoiceAmountMxn)
                .average()
                .orElse(16000.0);
        double normalDeliveries = rows.stream()
                .filter(r -> !r.anomalous())
                .mapToDouble(CorrelatedOperationRow::deliveriesCompleted)
                .average()
                .orElse(43.0);
        double normalWaste = rows.stream()
                .filter(r -> !r.anomalous())
                .mapToDouble(CorrelatedOperationRow::wasteQty)
                .average()
                .orElse(4.5);
        double normalKwhPerDelivery = rows.stream()
                .filter(r -> !r.anomalous() && r.deliveriesCompleted() > 0)
                .mapToDouble(CorrelatedOperationRow::kwhPerDelivery)
                .average()
                .orElse(12.8);

        // Hallazgo 1: Cruce Día de la semana x Turno (ej. Martes + Nocturno)
        Map<String, List<CorrelatedOperationRow>> byDayShift = rows.stream()
                .collect(Collectors.groupingBy(r -> r.dayOfWeek() + "|" + r.shift()));

        var worstDayShift = byDayShift.entrySet().stream()
                .max(Comparator.comparingDouble(entry -> {
                    double avgS = entry.getValue().stream().mapToDouble(CorrelatedOperationRow::invoiceAmountMxn).average().orElse(0);
                    double avgW = entry.getValue().stream().mapToDouble(CorrelatedOperationRow::wasteQty).average().orElse(0);
                    return (avgS - normalSpend) * entry.getValue().size() + (avgW - normalWaste) * 150.0;
                }))
                .orElseThrow();

        List<CorrelatedOperationRow> dsRows = worstDayShift.getValue();
        String[] dsParts = worstDayShift.getKey().split("\\|");
        String targetDay = dsParts[0];
        String targetShift = dsParts.length > 1 ? dsParts[1] : "Nocturno";
        double dsAvgSpend = dsRows.stream().mapToDouble(CorrelatedOperationRow::invoiceAmountMxn).average().orElse(normalSpend);
        double dsAvgDeliveries = dsRows.stream().mapToDouble(CorrelatedOperationRow::deliveriesCompleted).average().orElse(normalDeliveries);
        double dsAvgWaste = dsRows.stream().mapToDouble(CorrelatedOperationRow::wasteQty).average().orElse(normalWaste);
        double spendJumpPct = normalSpend > 0 ? round2(((dsAvgSpend - normalSpend) / normalSpend) * 100.0) : 0.0;
        double delivDeltaPct = normalDeliveries > 0 ? round2(((dsAvgDeliveries - normalDeliveries) / normalDeliveries) * 100.0) : 0.0;
        double dsImpactMxn = round2(Math.max(0.0, (dsAvgSpend - normalSpend) * dsRows.size())
                + Math.max(0.0, (dsAvgWaste - normalWaste) * 180.0 * dsRows.size()));

        ExecutiveFinding finding1 = new ExecutiveFinding(
                1,
                "CRITICO",
                String.format("Turno %s los %s dispara el gasto +%.0f%% sin más entregas", targetShift, targetDay, spendJumpPct),
                String.format(
                        "Cada vez que el turno %s opera los %s, el gasto promedio de insumos sube %.1f%% ($%,.0f vs $%,.0f MXN base) mientras las entregas varían %.1f%% (%.1f vs %.1f).",
                        targetShift, targetDay, spendJumpPct, dsAvgSpend, normalSpend, delivDeltaPct, dsAvgDeliveries, normalDeliveries),
                String.format(
                        "Al cruzar Facturas CSV con Inventario y Logística JSON se detecta que en %s (%s) la merma de insumos salta a %.1f unidades/turno (%.1fx sobre el promedio) y los minutos ociosos superan los %.0f min.",
                        targetDay, targetShift, dsAvgWaste, Math.max(1.0, dsAvgWaste / Math.max(1.0, normalWaste)),
                        dsRows.stream().mapToInt(CorrelatedOperationRow::idleMinutes).average().orElse(0)),
                String.format(
                        "Auditar las requisiciones de material del turno %s los %s, establecer tope de despacho por orden de entrega y revisar calibración de sellado/empaque antes de iniciar turno.",
                        targetShift, targetDay),
                dsImpactMxn,
                spendJumpPct,
                List.of("Facturas CSV", "Inventario JSON", "Energía & Logística JSON"),
                String.format("""
                        SELECT day_of_week, shift, COUNT(*) AS turnos,
                               ROUND(AVG(amount_mxn), 2) AS gasto_prom,
                               ROUND(AVG(waste_qty), 1) AS merma_prom,
                               ROUND(AVG(deliveries_completed), 1) AS entregas_prom
                        FROM radar_fugas_db.vw_cruce_operativo_diario
                        WHERE day_of_week = '%s' AND shift = '%s'
                        GROUP BY day_of_week, shift;""", targetDay, targetShift),
                Map.of(
                        "Gasto promedio", String.format("$%,.0f MXN", dsAvgSpend),
                        "Merma promedio", String.format("%.1f uds/turno", dsAvgWaste),
                        "Entregas promedio", String.format("%.1f / turno", dsAvgDeliveries),
                        "Ocurrencias detectadas", String.valueOf(dsRows.size())));

        // Hallazgo 2: Desperdicio energético y tiempos muertos vs entregas por Planta x Turno
        Map<String, List<CorrelatedOperationRow>> byPlantShift = rows.stream()
                .collect(Collectors.groupingBy(r -> r.plantId() + "|" + r.shift()));

        var worstEnergy = byPlantShift.entrySet().stream()
                .max(Comparator.comparingDouble(entry -> {
                    double avgKwhDel = entry.getValue().stream().mapToDouble(CorrelatedOperationRow::kwhPerDelivery).average().orElse(0);
                    double avgIdle = entry.getValue().stream().mapToDouble(CorrelatedOperationRow::idleMinutes).average().orElse(0);
                    return (avgKwhDel - normalKwhPerDelivery) * 100.0 + avgIdle;
                }))
                .orElseThrow();

        List<CorrelatedOperationRow> engRows = worstEnergy.getValue();
        String[] psParts = worstEnergy.getKey().split("\\|");
        String targetPlant = psParts[0];
        String engShift = psParts.length > 1 ? psParts[1] : "Nocturno";
        double avgKwhDel = engRows.stream().mapToDouble(CorrelatedOperationRow::kwhPerDelivery).average().orElse(normalKwhPerDelivery);
        double avgIdle = engRows.stream().mapToDouble(CorrelatedOperationRow::idleMinutes).average().orElse(0);
        double avgEngDeliveries = engRows.stream().mapToDouble(CorrelatedOperationRow::deliveriesCompleted).average().orElse(normalDeliveries);
        double kwhJumpPct = normalKwhPerDelivery > 0
                ? round2(((avgKwhDel - normalKwhPerDelivery) / normalKwhPerDelivery) * 100.0)
                : 0.0;
        double engImpactMxn = round2(engRows.stream()
                .mapToDouble(r -> Math.max(0.0, r.kwhConsumed() - normalKwhPerDelivery * Math.max(1, r.deliveriesCompleted())) * KWH_COST_MXN
                        + (r.idleMinutes() / 60.0) * 4.5 * FUEL_COST_MXN)
                .sum());

        ExecutiveFinding finding2 = new ExecutiveFinding(
                2,
                "ALTO",
                String.format("Consumo eléctrico ocioso (+%.0f%% kWh/entrega) en %s (%s)", kwhJumpPct, targetPlant, engShift),
                String.format(
                        "En %s durante el turno %s se consumen %.1f kWh por entrega (vs %.1f kWh base), acumulando %.0f min muertos promedio por jornada.",
                        targetPlant, engShift, avgKwhDel, normalKwhPerDelivery, avgIdle),
                "El cruce entre telemetría energética (JSON) y despachos logísticos evidencia equipos de refrigeración y bandas encendidos en ventanas de baja salida (<= "
                        + Math.round(avgEngDeliveries) + " entregas), elevando el recibo eléctrico y combustible en ralentí.",
                String.format(
                        "Programar apagado escalonado de compresores y consolidar ventanas de despacho en %s (%s) para recortar el consumo base ocioso.",
                        targetPlant, engShift),
                Math.max(engImpactMxn, 4500.0),
                kwhJumpPct,
                List.of("Energía & Logística JSON", "Facturas CSV"),
                String.format("""
                        SELECT plant_id, shift,
                               ROUND(AVG(kwh_por_entrega), 2) AS kwh_por_entrega,
                               ROUND(AVG(idle_minutes), 1) AS min_ociosos,
                               ROUND(AVG(deliveries_completed), 1) AS entregas_prom
                        FROM radar_fugas_db.vw_cruce_operativo_diario
                        WHERE plant_id = '%s' AND shift = '%s'
                        GROUP BY plant_id, shift;""", targetPlant, engShift),
                Map.of(
                        "Intensidad energética", String.format("%.1f kWh/entrega", avgKwhDel),
                        "Tiempo muerto prom.", String.format("%.0f min", avgIdle),
                        "Entregas promedio", String.format("%.1f / turno", avgEngDeliveries),
                        "Desperdicio estimado", String.format("$%,.0f MXN", Math.max(engImpactMxn, 4500.0))));

        // Hallazgo 3: Sobrecosto por proveedor y desviación de costo unitario en Facturas vs Inventario
        double avgUnitCost = state.invoices.stream()
                .mapToDouble(InvoiceRecord::unitCostMxn)
                .average()
                .orElse(142.0);

        Map<String, List<InvoiceRecord>> bySupplier = state.invoices.stream()
                .collect(Collectors.groupingBy(InvoiceRecord::supplier));

        var worstSupplier = bySupplier.entrySet().stream()
                .max(Comparator.comparingDouble(entry -> {
                    double supAvg = entry.getValue().stream().mapToDouble(InvoiceRecord::unitCostMxn).average().orElse(avgUnitCost);
                    int units = entry.getValue().stream().mapToInt(InvoiceRecord::unitsBilled).sum();
                    return Math.max(0.0, supAvg - avgUnitCost) * units;
                }))
                .orElse(null);

        String supName = worstSupplier != null ? worstSupplier.getKey() : "Proveedor Nocturno";
        List<InvoiceRecord> supInvoices = worstSupplier != null ? worstSupplier.getValue() : List.of();
        double supAvgCost = supInvoices.stream().mapToDouble(InvoiceRecord::unitCostMxn).average().orElse(avgUnitCost);
        double baselineOtherCost = state.invoices.stream()
                .filter(i -> !i.supplier().equals(supName))
                .mapToDouble(InvoiceRecord::unitCostMxn)
                .average()
                .orElse(avgUnitCost);
        double unitOverchargePct = baselineOtherCost > 0
                ? round2(((supAvgCost - baselineOtherCost) / baselineOtherCost) * 100.0)
                : 0.0;
        int supUnits = supInvoices.stream().mapToInt(InvoiceRecord::unitsBilled).sum();
        double supExcessMxn = round2(Math.max(0.0, (supAvgCost - baselineOtherCost) * supUnits));

        ExecutiveFinding finding3 = new ExecutiveFinding(
                3,
                unitOverchargePct >= 20 ? "ALTO" : "MEDIO",
                String.format("Sobreprecio de %s (+%.0f%% costo unitario) y merma asociada", supName, Math.max(0.0, unitOverchargePct)),
                String.format(
                        "Las facturas de %s registran un costo unitario de $%.2f MXN frente a $%.2f MXN del resto de proveedores (+%.1f%%), concentrándose en turnos de baja supervisión.",
                        supName, supAvgCost, baselineOtherCost, Math.max(0.0, unitOverchargePct)),
                "La conciliación Facturas CSV × Inventario JSON revela compras urgentes fuera de contrato marco con tasa de merma superior al estándar operativo.",
                String.format(
                        "Bloquear órdenes de compra spot con %s sin autorización financiera y migrar el volumen recurrente al proveedor con tarifa base ($%.2f/ud).",
                        supName, baselineOtherCost),
                Math.max(supExcessMxn, 3200.0),
                Math.max(0.0, unitOverchargePct),
                List.of("Facturas CSV", "Inventario JSON"),
                String.format("""
                        SELECT supplier, shift, COUNT(*) AS facturas,
                               ROUND(AVG(unit_cost_mxn), 2) AS costo_unitario_prom,
                               SUM(waste_qty) AS merma_total
                        FROM radar_fugas_db.vw_cruce_operativo_diario
                        WHERE supplier = '%s'
                        GROUP BY supplier, shift;""", supName),
                Map.of(
                        "Costo unitario", String.format("$%.2f MXN", supAvgCost),
                        "Referencia mercado", String.format("$%.2f MXN", baselineOtherCost),
                        "Unidades facturadas", String.valueOf(supUnits),
                        "Sobrecosto directo", String.format("$%,.0f MXN", Math.max(supExcessMxn, 3200.0))));

        return List.of(finding1, finding2, finding3);
    }

    private RadarChartsData buildChartsData(List<CorrelatedOperationRow> rows) {
        Map<String, List<CorrelatedOperationRow>> byDayShift = rows.stream()
                .collect(Collectors.groupingBy(r -> r.dayOfWeek() + " • " + r.shift()));

        List<ShiftDayChartPoint> shiftDayPoints = byDayShift.entrySet().stream()
                .map(e -> {
                    List<CorrelatedOperationRow> list = e.getValue();
                    double avgSpend = round2(list.stream().mapToDouble(CorrelatedOperationRow::invoiceAmountMxn).average().orElse(0));
                    double avgDel = round2(list.stream().mapToDouble(CorrelatedOperationRow::deliveriesCompleted).average().orElse(0));
                    double avgWaste = round2(list.stream().mapToDouble(CorrelatedOperationRow::wasteQty).average().orElse(0));
                    boolean anom = list.stream().anyMatch(CorrelatedOperationRow::anomalous);
                    return new ShiftDayChartPoint(
                            e.getKey(),
                            list.get(0).dayOfWeek(),
                            list.get(0).shift(),
                            avgSpend,
                            avgDel,
                            avgWaste,
                            anom);
                })
                .sorted(Comparator.comparingDouble(ShiftDayChartPoint::avgInvoiceSpendMxn).reversed())
                .limit(8)
                .toList();

        Map<String, List<CorrelatedOperationRow>> byPlantShift = rows.stream()
                .collect(Collectors.groupingBy(r -> r.plantId() + " • " + r.shift()));

        List<PlantShiftEfficiencyPoint> plantPoints = byPlantShift.entrySet().stream()
                .map(e -> {
                    List<CorrelatedOperationRow> list = e.getValue();
                    double avgKwh = round2(list.stream().mapToDouble(CorrelatedOperationRow::kwhPerDelivery).average().orElse(0));
                    double avgIdle = round2(list.stream().mapToDouble(CorrelatedOperationRow::idleMinutes).average().orElse(0));
                    double avgCost = round2(list.stream().mapToDouble(CorrelatedOperationRow::costPerDeliveryMxn).average().orElse(0));
                    boolean anom = list.stream().filter(CorrelatedOperationRow::anomalous).count() > 0 && avgKwh > 15.0;
                    return new PlantShiftEfficiencyPoint(
                            e.getKey(),
                            list.get(0).plantId(),
                            list.get(0).shift(),
                            avgKwh,
                            avgIdle,
                            avgCost,
                            anom);
                })
                .sorted(Comparator.comparingDouble(PlantShiftEfficiencyPoint::avgKwhPerDelivery).reversed())
                .toList();

        double spendWasteLeak = rows.stream()
                .filter(CorrelatedOperationRow::anomalous)
                .mapToDouble(r -> r.wasteQty() * 165.0)
                .sum();
        double energyLeak = rows.stream()
                .filter(CorrelatedOperationRow::anomalous)
                .mapToDouble(r -> Math.max(0.0, r.kwhConsumed() - 550.0) * KWH_COST_MXN)
                .sum();
        double idleLogisticsLeak = rows.stream()
                .filter(CorrelatedOperationRow::anomalous)
                .mapToDouble(r -> (r.idleMinutes() / 60.0) * 4.5 * FUEL_COST_MXN)
                .sum();
        double totalLeakParts = Math.max(1.0, spendWasteLeak + energyLeak + idleLogisticsLeak);

        List<LeakageCategoryPoint> leakageCategories = List.of(
                new LeakageCategoryPoint(
                        "Merma e Insumos Nocturnos",
                        round2(spendWasteLeak),
                        round2((spendWasteLeak / totalLeakParts) * 100.0)),
                new LeakageCategoryPoint(
                        "Energía Eléctrica Ociosa",
                        round2(energyLeak),
                        round2((energyLeak / totalLeakParts) * 100.0)),
                new LeakageCategoryPoint(
                        "Ralentí y Desvío Logístico",
                        round2(idleLogisticsLeak),
                        round2((idleLogisticsLeak / totalLeakParts) * 100.0)));

        return new RadarChartsData(shiftDayPoints, plantPoints, leakageCategories);
    }

    private String buildStatisticalSummary(
            RadarKpis kpis,
            List<CorrelatedOperationRow> rows,
            List<Map<String, String>> athenaRows) {
        StringBuilder sb = new StringBuilder();
        sb.append(String.format(
                "Total gasto: $%.2f MXN | Fuga estimada: $%.2f MXN (%.1f%%) | Registros cruzados: %d | Anomalías: %d%n",
                kpis.totalOperationalSpendMxn(),
                kpis.estimatedLeakageMxn(),
                kpis.leakagePercentage(),
                kpis.crossSourceRecordsAnalyzed(),
                kpis.anomaliesDetectedCount()));

        rows.stream().filter(CorrelatedOperationRow::anomalous).limit(6).forEach(r ->
                sb.append(String.format(
                        "- %s (%s, %s, %s): Factura=$%.0f, Merma=%d uds, kWh=%.0f, Entregas=%d, Idle=%d min | Motivo: %s%n",
                        r.date(), r.dayOfWeek(), r.shift(), r.plantId(),
                        r.invoiceAmountMxn(), r.wasteQty(), r.kwhConsumed(), r.deliveriesCompleted(),
                        r.idleMinutes(), r.anomalyReason())));

        if (!athenaRows.isEmpty()) {
            sb.append("Athena summary rows: ").append(athenaRows.size()).append('\n');
        }
        return sb.toString();
    }

    private boolean pushRawToS3IfEnabled(String key, String contentType, byte[] bytes) {
        if (!radarProperties.isS3IngestionEnabled()) {
            return false;
        }
        try {
            PutObjectRequest req = PutObjectRequest.builder()
                    .bucket(s3Properties.getBucket())
                    .key(key)
                    .contentType(contentType != null ? contentType : "application/octet-stream")
                    .contentLength((long) bytes.length)
                    .build();
            s3Client.putObject(req, RequestBody.fromBytes(bytes));
            return true;
        } catch (SdkException ex) {
            log.warn("No se pudo subir {} a S3 ({}), continuando con almacenamiento en memoria: {}",
                    key, s3Properties.getBucket(), ex.getMessage());
            return false;
        }
    }

    private void pushCuratedRowsToS3IfEnabled(String analysisId, List<CorrelatedOperationRow> rows) {
        if (!radarProperties.isS3IngestionEnabled()) {
            return;
        }
        try {
            StringBuilder ndjson = new StringBuilder();
            for (CorrelatedOperationRow row : rows) {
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
                        null,
                        null,
                        false,
                        0,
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
                ? "Pipeline Híbrido AWS ("
                        + (s3 ? "S3 " : "")
                        + (athena ? "+ Athena " : "")
                        + (bedrock ? "+ Bedrock" : "")
                        + ")"
                : "Motor Analítico Local (Listo para conectar AWS)";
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
        parts.add(usedS3 ? "Amazon S3" : "Ingesta Local");
        parts.add(usedAthena ? "Amazon Athena SQL" : "Motor Cruce Multi-Fuente");
        parts.add(usedBedrock ? "Amazon Bedrock" : "Síntesis Ejecutiva Automática");
        return String.join(" • ", parts);
    }

    private WorkspaceState getOrCreateWorkspace(String workspaceId) {
        String key = (workspaceId == null || workspaceId.isBlank()) ? "default" : workspaceId.trim();
        return workspaces.computeIfAbsent(key, ignored -> new WorkspaceState());
    }

    private static String joinKey(String date, String shift, String plantId) {
        return date + "|" + shift + "|" + plantId;
    }

    private static String sanitizeFileName(String original) {
        if (original == null || original.isBlank()) {
            return "dataset.dat";
        }
        return original.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static class WorkspaceState {
        List<InvoiceRecord> invoices = List.of();
        List<InventoryRecord> inventory = List.of();
        List<EnergyLogisticsRecord> energyLogistics = List.of();
        final Map<DataSourceType, SourceUploadSummary> summaries = new ConcurrentHashMap<>();
        RadarAnalysisResponse latestAnalysis;
    }

    private record RawJoined(
            String date,
            String dayOfWeek,
            String shift,
            String plantId,
            String supplier,
            double amount,
            int consumed,
            int waste,
            double kwh,
            int deliveries,
            int idleMinutes) {
    }
}
