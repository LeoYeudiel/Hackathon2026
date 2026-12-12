package com.hackathon.backend.radar.model;

public record CloudUsageRecord(
        String recordId,
        String date,
        String accountId,
        String region,
        String environment,
        String service,
        String resourceId,
        String resourceType,
        String ownerTag,
        String state,
        String usageType,
        double usageQuantity,
        double costUsd,
        double avgCpuPct,
        double p95CpuPct,
        double avgMemoryPct,
        double networkGbOut,
        long requestsCount,
        double errorRatePct,
        int idleHours,
        int storageGb,
        long tokensUsed,
        boolean autoStopEnabled) {
}
