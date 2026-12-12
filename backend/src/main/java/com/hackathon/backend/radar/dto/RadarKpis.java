package com.hackathon.backend.radar.dto;

public record RadarKpis(
        double totalCloudSpendUsd,
        double estimatedWasteUsd,
        double wastePercentage,
        double annualizedSavingsUsd,
        double untaggedSpendUsd,
        long totalRecordsAnalyzed,
        int resourcesEvaluated,
        int anomaliesDetectedCount) {
}
