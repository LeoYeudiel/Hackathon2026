package com.hackathon.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterUserRequest(
        @NotBlank(message = "El identificador cognitoSub es obligatorio")
        @Size(max = 128, message = "cognitoSub no puede superar 128 caracteres")
        String cognitoSub,

        @NotBlank(message = "El correo electronico es obligatorio")
        @Email(message = "El correo electronico no es valido")
        @Size(max = 255, message = "El correo electronico no puede superar 255 caracteres")
        String email,

        @NotBlank(message = "El nombre completo es obligatorio")
        @Size(min = 2, max = 150, message = "El nombre completo debe tener entre 2 y 150 caracteres")
        String fullName) {
}
