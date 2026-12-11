package com.hackathon.backend.dto.storage;

public record PresignedUploadResponse(
        String key,
        String uploadUrl,
        String downloadUrl,
        long expiresInSeconds) {
}
