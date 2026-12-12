package com.hackathon.backend.radar.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.config.AwsS3Properties;
import com.hackathon.backend.radar.dto.RadarAnalysisResponse;
import java.nio.file.Files;
import java.nio.file.Path;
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
}
