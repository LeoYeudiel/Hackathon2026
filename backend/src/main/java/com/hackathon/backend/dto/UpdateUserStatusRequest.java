package com.hackathon.backend.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateUserStatusRequest(
        @NotNull(message = "El estado activo es obligatorio")
        Boolean active) {
}
