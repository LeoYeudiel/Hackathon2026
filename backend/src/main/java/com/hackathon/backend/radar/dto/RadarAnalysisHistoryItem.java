package com.hackathon.backend.radar.dto;

import com.hackathon.backend.radar.entity.RadarAnalysisEntity;
import java.time.Instant;

public record RadarAnalysisHistoryItem(
        String analysisId,
        Instant analyzedAt,
        String executionEngine,
        double totalCloudSpendUsd,
        double estimatedWasteUsd,
        long totalRecordsAnalyzed,
        int anomaliesDetectedCount) {

    public static RadarAnalysisHistoryItem from(RadarAnalysisEntity entity) {
        return new RadarAnalysisHistoryItem(
                entity.getAnalysisId(),
                entity.getAnalyzedAt(),
                entity.getExecutionEngine(),
                entity.getTotalCloudSpendUsd(),
                entity.getEstimatedWasteUsd(),
                entity.getTotalRecordsAnalyzed(),
                entity.getAnomaliesDetectedCount());
    }
}
