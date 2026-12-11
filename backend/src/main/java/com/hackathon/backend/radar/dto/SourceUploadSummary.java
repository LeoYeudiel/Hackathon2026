package com.hackathon.backend.radar.dto;

import com.hackathon.backend.radar.model.DataSourceType;
import java.time.Instant;

public record SourceUploadSummary(
        DataSourceType sourceType,
        String displayName,
        String fileName,
        String s3Key,
        boolean storedInS3,
        int recordCount,
        String status,
        Instant uploadedAt) {
}
