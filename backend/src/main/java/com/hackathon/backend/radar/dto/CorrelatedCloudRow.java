package com.hackathon.backend.radar.dto;

public record CorrelatedCloudRow(
        String date,
        String accountId,
        String region,
        String environment,
        String service,
        String resourceId,
        String resourceType,
        String ownerTag,
        String state,
        double totalCostUsd,
        double estimatedWasteUsd,
        double avgCpuPct,
        int idleHours,
        long requestsCount,
        long tokensUsed,
        String wasteCategory,
        double anomalyScore,
        boolean anomalous,
        String anomalyReason) {
}
