package com.hackathon.backend.radar.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record UpdateFindingStatusRequest(
        @NotBlank(message = "El estado es obligatorio")
        @Pattern(
                regexp = "PENDIENTE|EN_PROGRESO|RESUELTO",
                message = "Estado permitido: PENDIENTE, EN_PROGRESO o RESUELTO")
        String status) {
}
