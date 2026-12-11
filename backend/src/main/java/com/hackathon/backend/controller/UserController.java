package com.hackathon.backend.controller;

import com.hackathon.backend.dto.UpdateUserRequest;
import com.hackathon.backend.dto.UserResponse;
import com.hackathon.backend.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@Tag(name = "Users", description = "Gestion de perfil y usuarios autenticados")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/users/me")
    @Operation(summary = "Obtener perfil actual", description = "Obtiene o sincroniza en base de datos al usuario autenticado desde su JWT de Cognito")
    public UserResponse getCurrentUser(@AuthenticationPrincipal Jwt jwt) {
        return userService.getOrSyncFromJwt(jwt);
    }

    @PutMapping("/users/me")
    @Operation(summary = "Actualizar perfil actual", description = "Actualiza el nombre completo del usuario autenticado")
    public UserResponse updateCurrentUser(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpdateUserRequest request) {
        return userService.updateProfile(jwt, request);
    }

    @GetMapping("/admin/users")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Listar todos los usuarios", description = "Requiere pertenecer al grupo ADMIN en AWS Cognito")
    public List<UserResponse> listAllUsers() {
        return userService.findAll();
    }
}
