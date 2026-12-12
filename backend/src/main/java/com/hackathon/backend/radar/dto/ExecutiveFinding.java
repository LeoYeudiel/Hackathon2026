package com.hackathon.backend.radar.dto;

import java.util.List;
import java.util.Map;

public record ExecutiveFinding(
        int rank,
        String severity,
        String title,
        String executiveSummary,
        String rootCause,
        String recommendation,
        double financialImpactUsd,
        double annualizedSavingsUsd,
        double deltaPercentage,
        List<String> sourcesCrossed,
        String evidenceSql,
        Map<String, String> supportingMetrics) {
}
