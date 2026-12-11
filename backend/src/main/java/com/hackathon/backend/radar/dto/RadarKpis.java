package com.hackathon.backend.radar.dto;

public record RadarKpis(
        double totalOperationalSpendMxn,
        double estimatedLeakageMxn,
        double leakagePercentage,
        int totalWasteUnits,
        int totalDeliveries,
        int crossSourceRecordsAnalyzed,
        int anomaliesDetectedCount) {
}
