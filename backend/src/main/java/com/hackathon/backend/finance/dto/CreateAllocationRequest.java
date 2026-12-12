package com.hackathon.backend.finance.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateAllocationRequest(
        @NotBlank(message = "El concepto o fuente es obligatorio")
        @Size(min = 2, max = 160)
        String source,

        @Min(value = 1, message = "El monto debe ser mayor a 0")
        double amountUsd) {
}
