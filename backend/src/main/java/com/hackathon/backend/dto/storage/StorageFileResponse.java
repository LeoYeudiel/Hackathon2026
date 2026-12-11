package com.hackathon.backend.dto.storage;

import java.time.Instant;

public record StorageFileResponse(
        String key,
        String fileName,
        String contentType,
        long size,
        String folder,
        String url,
        Instant lastModified) {
}
