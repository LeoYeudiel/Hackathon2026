package com.hackathon.backend.dto.storage;

public record DownloadedFile(
        byte[] content,
        String contentType,
        String fileName) {
}
