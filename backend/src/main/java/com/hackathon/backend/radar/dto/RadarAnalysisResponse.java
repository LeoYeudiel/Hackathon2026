package com.hackathon.backend.radar.dto;

import java.time.Instant;
import java.util.List;

public record RadarAnalysisResponse(
        String analysisId,
        Instant analyzedAt,
        String executionEngine,
        boolean usedAthena,
        boolean usedBedrock,
        AwsPipelineStatus awsStatus,
        RadarKpis kpis,
        List<ExecutiveFinding> topFindings,
        RadarChartsData charts,
        List<CorrelatedOperationRow> correlatedRows,
        List<SourceUploadSummary> sources) {
}
