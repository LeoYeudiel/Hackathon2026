package com.hackathon.backend.radar.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.radar.dto.ExecutiveFinding;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.ContentBlock;
import software.amazon.awssdk.services.bedrockruntime.model.ConversationRole;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseResponse;
import software.amazon.awssdk.services.bedrockruntime.model.InferenceConfiguration;
import software.amazon.awssdk.services.bedrockruntime.model.Message;

@Service
public class BedrockInsightsService {

    private static final Logger log = LoggerFactory.getLogger(BedrockInsightsService.class);

    private final BedrockRuntimeClient bedrockRuntimeClient;
    private final AwsRadarProperties radarProperties;
    private final ObjectMapper objectMapper;

    public BedrockInsightsService(
            BedrockRuntimeClient bedrockRuntimeClient,
            AwsRadarProperties radarProperties,
            ObjectMapper objectMapper) {
        this.bedrockRuntimeClient = bedrockRuntimeClient;
        this.radarProperties = radarProperties;
        this.objectMapper = objectMapper;
    }

    public boolean isBedrockEnabled() {
        return radarProperties.getBedrock().isEnabled();
    }

    public BedrockGenerationResult synthesizeTopFindings(
            List<ExecutiveFinding> deterministicFindings,
            String statisticalEvidenceSummary) {
        if (!isBedrockEnabled()) {
            return new BedrockGenerationResult(false, deterministicFindings);
        }

        try {
            String prompt = buildPrompt(deterministicFindings, statisticalEvidenceSummary);
            AwsRadarProperties.BedrockProperties bedrock = radarProperties.getBedrock();

            ConverseRequest request = ConverseRequest.builder()
                    .modelId(bedrock.getModelId())
                    .messages(Message.builder()
                            .role(ConversationRole.USER)
                            .content(ContentBlock.fromText(prompt))
                            .build())
                    .inferenceConfig(InferenceConfiguration.builder()
                            .maxTokens(bedrock.getMaxTokens())
                            .temperature(0.2f)
                            .build())
                    .build();

            ConverseResponse response = bedrockRuntimeClient.converse(request);
            String text = extractResponseText(response);
            Optional<List<ExecutiveFinding>> parsed = parseFindingsFromJson(text, deterministicFindings);
            if (parsed.isPresent() && !parsed.get().isEmpty()) {
                return new BedrockGenerationResult(true, parsed.get());
            }
            log.warn("Respuesta de Amazon Bedrock no pudo mapearse a JSON esperado; se usa sintesis deterministica");
            return new BedrockGenerationResult(false, deterministicFindings);
        } catch (SdkException ex) {
            log.warn("Error al invocar Amazon Bedrock ({}), se usa sintesis local: {}",
                    radarProperties.getBedrock().getModelId(), ex.getMessage());
            return new BedrockGenerationResult(false, deterministicFindings);
        }
    }

    private String buildPrompt(List<ExecutiveFinding> seedFindings, String summary) {
        StringBuilder sb = new StringBuilder();
        sb.append("""
                Eres un auditor operativo y financiero experto para una empresa industrial/logistica.
                Recibiste evidencia estadistica de un cruce multi-fuente en Amazon Athena (Facturas CSV + Inventario JSON + Energia/Logistica JSON).
                Redacta los 3 hallazgos ejecutivos mas criticos en espanol claro, directo y accionable, conservando exactamente las cifras calculadas.

                Evidencia estadistica del cruce:
                """).append(summary).append("\n\nHallazgos base detectados:\n");

        for (ExecutiveFinding f : seedFindings) {
            sb.append(String.format(
                    "- Rank %d | Severidad: %s | Titulo base: %s | Impacto MXN: %.2f | Delta %%: %.1f | Metricas: %s%n",
                    f.rank(), f.severity(), f.title(), f.financialImpactMxn(), f.deltaPercentage(), f.supportingMetrics()));
        }

        sb.append("""

                Devuelve UNICAMENTE un arreglo JSON valido (sin texto extra) con exactamente 3 objetos con esta estructura:
                [
                  {
                    "rank": 1,
                    "severity": "CRITICO",
                    "title": "Titulo ejecutivo corto",
                    "executiveSummary": "Resumen en 1-2 frases con impacto exacto",
                    "rootCause": "Explicacion de causa raiz cruzando las fuentes",
                    "recommendation": "Accion operativa concreta para eliminar la fuga"
                  }
                ]
                """);
        return sb.toString();
    }

    private String extractResponseText(ConverseResponse response) {
        if (response == null || response.output() == null || response.output().message() == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (ContentBlock block : response.output().message().content()) {
            if (block.text() != null) {
                sb.append(block.text());
            }
        }
        return sb.toString();
    }

    private Optional<List<ExecutiveFinding>> parseFindingsFromJson(
            String rawText,
            List<ExecutiveFinding> seedFindings) {
        if (rawText == null || rawText.isBlank()) {
            return Optional.empty();
        }
        String cleaned = rawText.trim();
        int start = cleaned.indexOf('[');
        int end = cleaned.lastIndexOf(']');
        if (start < 0 || end <= start) {
            return Optional.empty();
        }
        String jsonSlice = cleaned.substring(start, end + 1);
        try {
            List<JsonNode> nodes = objectMapper.readValue(jsonSlice, new TypeReference<>() {});
            List<ExecutiveFinding> merged = new ArrayList<>();
            for (int i = 0; i < Math.min(3, nodes.size()); i++) {
                JsonNode node = nodes.get(i);
                ExecutiveFinding seed = i < seedFindings.size() ? seedFindings.get(i) : seedFindings.get(0);
                merged.add(new ExecutiveFinding(
                        i + 1,
                        textOr(node, "severity", seed.severity()),
                        textOr(node, "title", seed.title()),
                        textOr(node, "executiveSummary", seed.executiveSummary()),
                        textOr(node, "rootCause", seed.rootCause()),
                        textOr(node, "recommendation", seed.recommendation()),
                        seed.financialImpactMxn(),
                        seed.deltaPercentage(),
                        seed.sourcesCrossed(),
                        seed.evidenceSql(),
                        seed.supportingMetrics()));
            }
            return Optional.of(merged);
        } catch (Exception ex) {
            log.warn("Error parseando JSON de Bedrock: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    private static String textOr(JsonNode node, String field, String fallback) {
        return node.hasNonNull(field) && !node.get(field).asText().isBlank()
                ? node.get(field).asText().trim()
                : fallback;
    }

    public record BedrockGenerationResult(boolean usedBedrock, List<ExecutiveFinding> findings) {
    }
}
