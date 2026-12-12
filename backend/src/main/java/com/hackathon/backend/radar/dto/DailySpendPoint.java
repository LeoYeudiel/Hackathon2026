package com.hackathon.backend.radar.dto;

public record DailySpendPoint(
        String date,
        double actualCostUsd,
        double baselineCostUsd,
        double wasteUsd,
        boolean anomalous) {
}
