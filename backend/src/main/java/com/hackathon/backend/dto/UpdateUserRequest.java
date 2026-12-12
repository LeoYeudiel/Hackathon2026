package com.hackathon.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateUserRequest(
        @NotBlank(message = "El nombre completo es obligatorio")
        @Size(max = 150, message = "El nombre completo no puede superar los 150 caracteres")
        String fullName,

        @Size(max = 30, message = "El telefono no puede superar los 30 caracteres")
        String phone,

        @Size(max = 300, message = "La descripcion no puede superar los 300 caracteres")
        String bio,

        @Size(max = 10, message = "La moneda no puede superar los 10 caracteres")
        String currency) {
}
