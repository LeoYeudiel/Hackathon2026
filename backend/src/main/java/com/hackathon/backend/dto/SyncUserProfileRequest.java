package com.hackathon.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

public record SyncUserProfileRequest(
        @Email(message = "El correo electronico no es valido")
        @Size(max = 255, message = "El correo electronico no puede superar 255 caracteres")
        String email,

        @Size(max = 150, message = "El nombre completo no puede superar 150 caracteres")
        String fullName) {
}
