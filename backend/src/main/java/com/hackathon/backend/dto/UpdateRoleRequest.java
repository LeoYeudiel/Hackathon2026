package com.hackathon.backend.dto;

import com.hackathon.backend.model.Role;
import jakarta.validation.constraints.NotNull;

public record UpdateRoleRequest(
        @NotNull(message = "El rol es obligatorio (USER o ADMIN)")
        Role role) {
}
