package com.hackathon.backend.dto.storage;

import jakarta.validation.constraints.NotBlank;

public record PresignedUploadRequest(
        @NotBlank(message = "El nombre del archivo es obligatorio")
        String fileName,
        @NotBlank(message = "El tipo de contenido (contentType) es obligatorio")
        String contentType,
        String folder) {
}
