package com.hackathon.backend.radar.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.radar.dto.ExecutiveFinding;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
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
        return synthesizeTopFindings(deterministicFindings, statisticalEvidenceSummary, "es");
    }

    public BedrockGenerationResult synthesizeTopFindings(
            List<ExecutiveFinding> deterministicFindings,
            String statisticalEvidenceSummary,
            String language) {
        if (deterministicFindings == null || deterministicFindings.isEmpty()) {
            return new BedrockGenerationResult(false, List.of());
        }
        if (!isBedrockEnabled()) {
            return new BedrockGenerationResult(false, deterministicFindings);
        }

        try {
            String lang = "en".equalsIgnoreCase(language) ? "en" : "es";
            String prompt = buildPrompt(deterministicFindings, statisticalEvidenceSummary, lang);
            AwsRadarProperties.BedrockProperties bedrock = radarProperties.getBedrock();

            ConverseResponse response = invokeWithInferenceProfileFallback(
                    bedrock.getModelId(),
                    bedrock.getRegion(),
                    prompt,
                    bedrock.getMaxTokens());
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

    private ConverseResponse invokeWithInferenceProfileFallback(
            String modelId,
            String region,
            String prompt,
            int maxTokens) {
        try {
            return invokeConverse(modelId, prompt, maxTokens);
        } catch (SdkException ex) {
            if (!requiresInferenceProfile(ex) || hasProfilePrefix(modelId)) {
                throw ex;
            }
            String regionalProfileId = resolveRegionalPrefix(region) + "." + modelId.trim();
            log.info("Bedrock requiere inference profile para {}; reintentando con {}", modelId, regionalProfileId);
            try {
                return invokeConverse(regionalProfileId, prompt, maxTokens);
            } catch (SdkException retryEx) {
                String globalProfileId = "global." + modelId.trim();
                if (requiresInferenceProfile(retryEx) && !regionalProfileId.equals(globalProfileId)) {
                    log.info("Reintentando con perfil global {}", globalProfileId);
                    return invokeConverse(globalProfileId, prompt, maxTokens);
                }
                throw retryEx;
            }
        }
    }

    private ConverseResponse invokeConverse(String modelId, String prompt, int maxTokens) {
        ConverseRequest request = ConverseRequest.builder()
                .modelId(modelId)
                .messages(Message.builder()
                        .role(ConversationRole.USER)
                        .content(ContentBlock.fromText(prompt))
                        .build())
                .inferenceConfig(InferenceConfiguration.builder()
                        .maxTokens(maxTokens)
                        .temperature(0.2f)
                        .build())
                .build();
        return bedrockRuntimeClient.converse(request);
    }

    private boolean requiresInferenceProfile(SdkException ex) {
        String msg = ex.getMessage() != null ? ex.getMessage().toLowerCase(Locale.ROOT) : "";
        return msg.contains("inference profile") || msg.contains("on-demand throughput");
    }

    private boolean hasProfilePrefix(String modelId) {
        if (modelId == null) {
            return false;
        }
        String lower = modelId.trim().toLowerCase(Locale.ROOT);
        return lower.startsWith("us.")
                || lower.startsWith("eu.")
                || lower.startsWith("ap.")
                || lower.startsWith("apac.")
                || lower.startsWith("global.")
                || lower.startsWith("arn:");
    }

    private String resolveRegionalPrefix(String region) {
        String r = region != null ? region.trim().toLowerCase(Locale.ROOT) : "us-east-1";
        if (r.startsWith("eu-")) {
            return "eu";
        }
        if (r.startsWith("ap-")) {
            return "apac";
        }
        return "us";
    }

    private String buildPrompt(List<ExecutiveFinding> seedFindings, String summary, String lang) {
        int count = seedFindings.size();
        String detectedServices = seedFindings.stream()
                .flatMap(f -> f.sourcesCrossed() != null ? f.sourcesCrossed().stream() : java.util.stream.Stream.empty())
                .distinct()
                .collect(java.util.stream.Collectors.joining(", "));
        if (detectedServices.isBlank()) {
            detectedServices = "en".equals(lang) ? "analyzed AWS services" : "servicios AWS analizados";
        }

        StringBuilder sb = new StringBuilder();
        if ("en".equals(lang)) {
            sb.append(String.format("""
                    You are a Principal FinOps Architect specialized in AWS cost optimization.
                    You received statistical evidence strictly for these services: %s.
                    Write the %d detected executive findings in clear, concise, actionable English while preserving the exact USD figures.
                    IMPORTANT: Mention ONLY the services listed in the base findings; DO NOT mention or recommend actions for AWS services not selected by the user.

                    FinOps statistical evidence:
                    """, detectedServices, count));
        } else {
            sb.append(String.format("""
                    Eres un Arquitecto Principal FinOps experto en optimizacion de costos en AWS.
                    Recibiste evidencia estadistica consolidada unicamente de estos servicios: %s.
                    Redacta los %d hallazgos ejecutivos detectados en espanol claro, directo y accionable, conservando exactamente las cifras en USD calculadas.
                    IMPORTANTE: Usa UNICAMENTE los servicios mencionados en los hallazgos base; NO menciones ni recomiendes acciones para servicios AWS que el usuario no tenga seleccionados o que no aparezcan en la evidencia.

                    Evidencia estadistica FinOps:
                    """, detectedServices, count));
        }
        sb.append(summary).append("\n\nBase findings / Hallazgos base:\n");

        for (ExecutiveFinding f : seedFindings) {
            sb.append(String.format(
                    "- Rank %d | Severity: %s | Base Title: %s | Impact USD/mo: %.2f | Annual Savings USD: %.2f | Delta %%: %.1f | Metrics: %s%n",
                    f.rank(), f.severity(), f.title(), f.financialImpactUsd(), f.annualizedSavingsUsd(),
                    f.deltaPercentage(), f.supportingMetrics()));
        }

        String jsonInstruction = "en".equals(lang)
                ? """

                Return ONLY a valid JSON array (no extra text) with exactly %d objects using this structure:
                [
                  {
                    "rank": 1,
                    "severity": "CRITICO",
                    "title": "Short executive FinOps title in English",
                    "executiveSummary": "1-2 sentence summary with exact USD impact",
                    "rootCause": "Root cause explanation across detected AWS telemetry",
                    "recommendation": "Concrete technical FinOps remediation action"
                  }
                ]
                """
                : """

                Devuelve UNICAMENTE un arreglo JSON valido (sin texto extra) con exactamente %d objetos con esta estructura:
                [
                  {
                    "rank": 1,
                    "severity": "CRITICO",
                    "title": "Titulo ejecutivo FinOps corto",
                    "executiveSummary": "Resumen en 1-2 frases con impacto exacto en USD",
                    "rootCause": "Explicacion de causa raiz cruzando las metricas detectadas",
                    "recommendation": "Accion tecnica concreta de remediacion FinOps"
                  }
                ]
                """;
        sb.append(String.format(jsonInstruction, count));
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
            int maxItems = Math.min(seedFindings.size(), nodes.size());
            for (int i = 0; i < maxItems; i++) {
                JsonNode node = nodes.get(i);
                ExecutiveFinding seed = seedFindings.get(i);
                merged.add(new ExecutiveFinding(
                        i + 1,
                        textOr(node, "severity", seed.severity()),
                        textOr(node, "title", seed.title()),
                        textOr(node, "executiveSummary", seed.executiveSummary()),
                        textOr(node, "rootCause", seed.rootCause()),
                        textOr(node, "recommendation", seed.recommendation()),
                        seed.financialImpactUsd(),
                        seed.annualizedSavingsUsd(),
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
