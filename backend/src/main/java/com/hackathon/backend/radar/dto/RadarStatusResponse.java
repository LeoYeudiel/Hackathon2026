package com.hackathon.backend.radar.dto;

import java.util.List;

public record RadarStatusResponse(
        AwsPipelineStatus awsStatus,
        List<SourceUploadSummary> sources,
        boolean readyToAnalyze,
        boolean hasLatestAnalysis) {
}
