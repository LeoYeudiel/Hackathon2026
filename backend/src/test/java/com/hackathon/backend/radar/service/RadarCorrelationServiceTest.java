package com.hackathon.backend.radar.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.config.AwsS3Properties;
import com.hackathon.backend.radar.dto.CorrelatedCloudRow;
import com.hackathon.backend.radar.dto.DailySpendPoint;
import com.hackathon.backend.radar.dto.RadarAnalysisResponse;
import com.hackathon.backend.radar.model.DataSourceType;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.s3.S3Client;

class RadarCorrelationServiceTest {

    @Test
    void shouldStreamProcessOneMillionRowsFromExternalSampleDataIfPresent() {
        Path externalDir = Path.of("..", "sample-data").normalize();
        if (!Files.isRegularFile(externalDir.resolve("01_aws_billing_cur.csv"))) {
            return;
        }

        ObjectMapper objectMapper = new ObjectMapper();
        AwsRadarProperties radarProps = new AwsRadarProperties();
        radarProps.setSampleDataDir(externalDir.toString());
        radarProps.setUseCompactSampleData(false);

        AwsS3Properties s3Props = new AwsS3Properties();
        AthenaQueryService athena = mock(AthenaQueryService.class);
        when(athena.runCrossSourceSummaryQuery()).thenReturn(Optional.empty());
        BedrockInsightsService bedrock = mock(BedrockInsightsService.class);
        when(bedrock.synthesizeTopFindings(any(), anyString()))
                .thenAnswer(inv -> new BedrockInsightsService.BedrockGenerationResult(
                        false, inv.getArgument(0)));

        RadarCorrelationService service = new RadarCorrelationService(
                new RadarDatasetParser(objectMapper),
                new RadarSampleDataService(radarProps),
                athena,
                bedrock,
                mock(S3Client.class),
                s3Props,
                radarProps,
                objectMapper);

        RadarAnalysisResponse response = service.loadDemoAndAnalyze("perf-test-1m");

        assertThat(response.sources()).hasSize(10);
        assertThat(response.kpis().totalRecordsAnalyzed()).isEqualTo(1_000_000L);
        assertThat(response.kpis().estimatedWasteUsd()).isGreaterThan(0.0);
        assertThat(response.topFindings()).hasSize(3);
        assertThat(response.correlatedRows()).hasSizeLessThanOrEqualTo(120);
    }

    @Test
    void shouldValidateAllTwelveMultiProfileScenarios() throws IOException {
        Path scenariosDir = Path.of("..", "sample-data", "scenarios").normalize();
        if (!Files.isDirectory(scenariosDir)) {
            return;
        }

        ObjectMapper objectMapper = new ObjectMapper();
        AwsRadarProperties radarProps = new AwsRadarProperties();
        AwsS3Properties s3Props = new AwsS3Properties();
        AthenaQueryService athena = mock(AthenaQueryService.class);
        when(athena.runCrossSourceSummaryQuery()).thenReturn(Optional.empty());
        BedrockInsightsService bedrock = mock(BedrockInsightsService.class);
        when(bedrock.synthesizeTopFindings(any(), anyString()))
                .thenAnswer(inv -> new BedrockInsightsService.BedrockGenerationResult(
                        false, inv.getArgument(0)));

        RadarCorrelationService service = new RadarCorrelationService(
                new RadarDatasetParser(objectMapper),
                new RadarSampleDataService(radarProps),
                athena,
                bedrock,
                mock(S3Client.class),
                s3Props,
                radarProps,
                objectMapper);

        List<String> entities = List.of("empresa-grande", "empresa-mediana", "empresa-chica", "freelancer");
        List<String> cases = List.of("01-critico", "02-usual", "03-saludable");

        for (String entity : entities) {
            for (String caseId : cases) {
                Path folder = scenariosDir.resolve(entity).resolve(caseId);
                Path configFile = folder.resolve("config-budget.json");
                assertThat(Files.isRegularFile(configFile)).as("Config missing for %s/%s", entity, caseId).isTrue();

                JsonNode config = objectMapper.readTree(Files.readString(configFile));
                JsonNode selectedSources = config.get("onboardingConfig").get("selectedSources");
                String workspaceId = entity + "-" + caseId;

                for (JsonNode srcNode : selectedSources) {
                    DataSourceType sourceType = DataSourceType.valueOf(srcNode.asText());
                    Path csvFile = folder.resolve(sourceType.getSampleFileName());
                    assertThat(Files.isRegularFile(csvFile)).as("CSV missing: %s", csvFile).isTrue();
                    long size = Files.size(csvFile);
                    try (InputStream in = Files.newInputStream(csvFile)) {
                        service.uploadSource(sourceType, sourceType.getSampleFileName(), "text/csv", in, size, workspaceId);
                    }
                }

                RadarAnalysisResponse res = service.analyze(workspaceId);
                long anomalousDays = res.charts().dailySpendTrend().stream()
                        .filter(DailySpendPoint::anomalous)
                        .count();

                if ("01-critico".equals(caseId)) {
                    assertThat(res.kpis().anomaliesDetectedCount())
                            .as("%s/%s anomalies", entity, caseId)
                            .isGreaterThan(0);
                    assertThat(res.kpis().wastePercentage())
                            .as("%s/%s wastePercentage", entity, caseId)
                            .isGreaterThanOrEqualTo(35.0);
                    assertThat(res.kpis().untaggedSpendUsd())
                            .as("%s/%s untagged", entity, caseId)
                            .isGreaterThan(0.0);
                    assertThat(anomalousDays)
                            .as("%s/%s MAD anomalous days", entity, caseId)
                            .isGreaterThan(0L);
                    assertThat(res.topFindings())
                            .as("%s/%s topFindings", entity, caseId)
                            .isNotEmpty()
                            .allSatisfy(f -> assertThat(f.financialImpactUsd()).isGreaterThan(0.0));

                    if ("freelancer".equals(entity)) {
                        // Solo tiene CUR, EC2, S3 y Lambda: no debe mencionar servicios no seleccionados
                        assertThat(res.topFindings()).allSatisfy(f -> {
                            String joined = String.join(" ",
                                    f.title(), f.executiveSummary(), f.rootCause(),
                                    f.recommendation(), f.evidenceSql(),
                                    String.join(" ", f.sourcesCrossed())).toLowerCase();
                            assertThat(joined)
                                    .doesNotContainPattern("\\b(rds|ebs|elb|cloudwatch|bedrock)\\b")
                                    .doesNotContain("nat gateway");
                        });
                    } else if ("empresa-chica".equals(entity)) {
                        // Solo tiene CUR, EC2, RDS, S3 y CloudWatch: no debe mencionar servicios no seleccionados
                        assertThat(res.topFindings()).allSatisfy(f -> {
                            String joined = String.join(" ",
                                    f.title(), f.executiveSummary(), f.rootCause(),
                                    f.recommendation(), f.evidenceSql(),
                                    String.join(" ", f.sourcesCrossed())).toLowerCase();
                            assertThat(joined)
                                    .doesNotContainPattern("\\b(lambda|ebs|elb|bedrock)\\b")
                                    .doesNotContain("nat gateway");
                        });
                    }
                } else if ("02-usual".equals(caseId)) {
                    assertThat(res.kpis().anomaliesDetectedCount())
                            .as("%s/%s anomalies", entity, caseId)
                            .isGreaterThan(0);
                    assertThat(res.kpis().wastePercentage())
                            .as("%s/%s wastePercentage", entity, caseId)
                            .isBetween(10.0, 35.0);
                    assertThat(res.topFindings())
                            .as("%s/%s topFindings", entity, caseId)
                            .isNotEmpty()
                            .allSatisfy(f -> assertThat(f.financialImpactUsd()).isGreaterThan(0.0));
                } else {
                    assertThat(res.kpis().anomaliesDetectedCount())
                            .as("%s/%s anomalies", entity, caseId)
                            .isZero();
                    assertThat(res.kpis().estimatedWasteUsd())
                            .as("%s/%s wasteUsd", entity, caseId)
                            .isZero();
                    assertThat(res.kpis().wastePercentage())
                            .as("%s/%s wastePercentage", entity, caseId)
                            .isZero();
                    assertThat(res.kpis().untaggedSpendUsd())
                            .as("%s/%s untaggedSpendUsd", entity, caseId)
                            .isZero();
                    assertThat(anomalousDays)
                            .as("%s/%s MAD anomalous days", entity, caseId)
                            .isZero();
                    assertThat(res.topFindings())
                            .as("%s/%s topFindings should be empty when healthy", entity, caseId)
                            .isEmpty();
                }
            }
        }

        RadarAnalysisResponse englishRes = service.analyze("freelancer-01-critico", "en");
        assertThat(englishRes.topFindings())
                .isNotEmpty()
                .allSatisfy(f -> assertThat(f.executiveSummary().toLowerCase())
                        .containsPattern("detected|identified")
                        .doesNotContain("se detectaron", "se identificaron"));
        assertThat(englishRes.correlatedRows().stream().filter(CorrelatedCloudRow::anomalous).toList())
                .isNotEmpty()
                .allSatisfy(r -> assertThat(r.anomalyReason().toLowerCase())
                        .doesNotContain("sin tag owner", "recurso huérfano", "entorno "));
    }
}
