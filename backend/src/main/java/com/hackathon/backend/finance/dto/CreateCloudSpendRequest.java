package com.hackathon.backend.finance.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateCloudSpendRequest(
        @NotBlank(message = "El nombre del gasto es obligatorio")
        @Size(min = 2, max = 160)
        String name,

        @NotBlank(message = "La categoria es obligatoria")
        @Size(max = 60)
        String category,

        @NotBlank(message = "El entorno es obligatorio")
        @Size(max = 20)
        String environment,

        @Min(value = 1, message = "El monto debe ser mayor a 0")
        double amountUsd) {
}
