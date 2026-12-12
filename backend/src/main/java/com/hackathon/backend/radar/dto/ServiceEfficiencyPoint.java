package com.hackathon.backend.radar.dto;

public record ServiceEfficiencyPoint(
        String service,
        String environment,
        double totalCostUsd,
        double wasteCostUsd,
        double avgUtilizationPct,
        int anomalyCount,
        boolean anomalous) {
}
