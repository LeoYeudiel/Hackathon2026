package com.hackathon.backend.radar.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.radar.dto.ExecutiveFinding;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.ContentBlock;
import software.amazon.awssdk.services.bedrockruntime.model.ConversationRole;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseOutput;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseResponse;
import software.amazon.awssdk.services.bedrockruntime.model.Message;
import software.amazon.awssdk.services.bedrockruntime.model.ValidationException;

class BedrockInsightsServiceTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void shouldInvokeDirectModelIdAndParseMarkdownWrappedJson() {
        BedrockRuntimeClient client = mock(BedrockRuntimeClient.class);
        AwsRadarProperties props = enabledProps("us-east-2", "anthropic.claude-haiku-5-5");

        when(client.converse(any(ConverseRequest.class))).thenReturn(mockJsonResponse());

        BedrockInsightsService service = new BedrockInsightsService(client, props, objectMapper);
        var result = service.synthesizeTopFindings(seedFindings(), "resumen estadistico");

        assertThat(result.usedBedrock()).isTrue();
        assertThat(result.findings()).hasSize(1);
        assertThat(result.findings().get(0).title()).isEqualTo("Fuga en turno nocturno");

        ArgumentCaptor<ConverseRequest> captor = ArgumentCaptor.forClass(ConverseRequest.class);
        verify(client, times(1)).converse(captor.capture());
        assertThat(captor.getValue().modelId()).isEqualTo("anthropic.claude-haiku-5-5");
    }

    @Test
    void shouldFallbackToUsInferenceProfileWhenOnDemandRequiresProfile() {
        BedrockRuntimeClient client = mock(BedrockRuntimeClient.class);
        AwsRadarProperties props = enabledProps("us-east-2", "anthropic.claude-haiku-5-5");

        when(client.converse(any(ConverseRequest.class)))
                .thenThrow(ValidationException.builder()
                        .message("Invocation of model ID anthropic.claude-haiku-5-5 with on-demand throughput isn't supported. Retry your request with the ID or ARN of an inference profile.")
                        .build())
                .thenReturn(mockJsonResponse());

        BedrockInsightsService service = new BedrockInsightsService(client, props, objectMapper);
        var result = service.synthesizeTopFindings(seedFindings(), "resumen estadistico");

        assertThat(result.usedBedrock()).isTrue();

        ArgumentCaptor<ConverseRequest> captor = ArgumentCaptor.forClass(ConverseRequest.class);
        verify(client, times(2)).converse(captor.capture());
        assertThat(captor.getAllValues().get(0).modelId()).isEqualTo("anthropic.claude-haiku-5-5");
        assertThat(captor.getAllValues().get(1).modelId()).isEqualTo("us.anthropic.claude-haiku-5-5");
    }

    private AwsRadarProperties enabledProps(String region, String modelId) {
        AwsRadarProperties props = new AwsRadarProperties();
        props.getBedrock().setEnabled(true);
        props.getBedrock().setRegion(region);
        props.getBedrock().setModelId(modelId);
        return props;
    }

    private ConverseResponse mockJsonResponse() {
        String json = """
                ```json
                [
                  {
                    "rank": 1,
                    "severity": "CRITICO",
                    "title": "Fuga en turno nocturno",
                    "executiveSummary": "Sobregasto sin entregas.",
                    "rootCause": "Merma y energia ociosa.",
                    "recommendation": "Auditar requisiciones."
                  }
                ]
                ```
                """;
        return ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText(json))
                                .build())
                        .build())
                .build();
    }

    private List<ExecutiveFinding> seedFindings() {
        return List.of(new ExecutiveFinding(
                1,
                "CRITICO",
                "Titulo base",
                "Resumen base",
                "Causa base",
                "Accion base",
                12000.0,
                28.0,
                List.of("Facturas CSV", "Inventario JSON"),
                "SELECT 1;",
                Map.of("Gasto", "$22,000")));
    }
}
