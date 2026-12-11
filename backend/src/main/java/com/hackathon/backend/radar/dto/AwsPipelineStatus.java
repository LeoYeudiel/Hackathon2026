package com.hackathon.backend.radar.dto;

public record AwsPipelineStatus(
        boolean s3IngestionEnabled,
        String s3Bucket,
        boolean athenaEnabled,
        String athenaDatabase,
        boolean bedrockEnabled,
        String bedrockModelId,
        String activeEngineLabel) {
}
