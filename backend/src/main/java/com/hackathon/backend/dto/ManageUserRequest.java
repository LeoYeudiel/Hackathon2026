package com.hackathon.backend.dto;

import com.hackathon.backend.model.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ManageUserRequest(
        @NotBlank(message = "El nombre completo es obligatorio")
        @Size(min = 2, max = 150, message = "El nombre completo debe tener entre 2 y 150 caracteres")
        String fullName,

        @NotBlank(message = "El correo electronico es obligatorio")
        @Email(message = "El correo electronico no es valido")
        @Size(max = 255, message = "El correo electronico no puede superar los 255 caracteres")
        String email,

        @Size(max = 30, message = "El telefono no puede superar los 30 caracteres")
        String phone,

        @NotNull(message = "El rol es obligatorio (USER o ADMIN)")
        Role role,

        boolean active) {
}
