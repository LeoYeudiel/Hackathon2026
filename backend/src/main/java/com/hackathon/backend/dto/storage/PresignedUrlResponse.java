package com.hackathon.backend.dto.storage;

public record PresignedUrlResponse(
        String key,
        String url,
        long expiresInSeconds) {
}
