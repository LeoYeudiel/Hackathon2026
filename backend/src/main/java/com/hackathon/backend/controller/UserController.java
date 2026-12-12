package com.hackathon.backend.controller;

import com.hackathon.backend.dto.ManageUserRequest;
import com.hackathon.backend.dto.SyncUserProfileRequest;
import com.hackathon.backend.dto.UpdatePreferencesRequest;
import com.hackathon.backend.dto.UpdateRoleRequest;
import com.hackathon.backend.dto.UpdateUserRequest;
import com.hackathon.backend.dto.UpdateUserStatusRequest;
import com.hackathon.backend.dto.UserActivityResponse;
import com.hackathon.backend.dto.UserResponse;
import com.hackathon.backend.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
@Tag(name = "Users", description = "Gestion de perfil, preferencias, actividad, roles y CRUD de usuarios persistidos en BD")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/me")
    @Operation(summary = "Obtener perfil actual", description = "Obtiene o sincroniza en base de datos al usuario autenticado desde su JWT de Cognito")
    public UserResponse getCurrentUser(@AuthenticationPrincipal Jwt jwt) {
        return userService.getOrSyncFromJwt(jwt);
    }

    @PostMapping("/me/sync")
    @Operation(summary = "Sincronizar perfil desde Cognito", description = "Sincroniza o repara correo y nombre completo reales desde el idToken de Cognito")
    public UserResponse syncCurrentUser(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody(required = false) SyncUserProfileRequest request) {
        return userService.syncFromJwt(jwt, request);
    }

    @PutMapping("/me")
    @Operation(summary = "Actualizar perfil actual", description = "Persiste nombre completo, telefono, descripcion y moneda del usuario autenticado")
    public UserResponse updateCurrentUser(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpdateUserRequest request) {
        return userService.updateProfile(jwt, request);
    }

    @PatchMapping("/me/preferences")
    @Operation(summary = "Guardar preferencias visuales", description = "Persiste modo claro/oscuro y color de acento en la base de datos")
    public UserResponse updatePreferences(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpdatePreferencesRequest request) {
        return userService.updatePreferences(jwt, request);
    }

    @GetMapping("/me/activity")
    @Operation(summary = "Obtener actividad reciente", description = "Devuelve los ultimos eventos registrados en la base de datos para el usuario")
    public List<UserActivityResponse> getRecentActivity(@AuthenticationPrincipal Jwt jwt) {
        return userService.getRecentActivity(jwt);
    }

    @PatchMapping("/me/role")
    @Operation(summary = "Cambiar rol del usuario actual", description = "Cambia el rol del usuario autenticado entre USER y ADMIN")
    public UserResponse updateCurrentUserRole(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpdateRoleRequest request) {
        return userService.updateCurrentUserRole(jwt, request.role());
    }

    @GetMapping
    @Operation(summary = "Listar todos los usuarios", description = "Requiere rol ADMIN en base de datos o en Cognito")
    public List<UserResponse> listUsers(@AuthenticationPrincipal Jwt jwt) {
        return userService.findAllForAdmin(jwt);
    }

    @PostMapping
    @Operation(summary = "Crear usuario", description = "Crea un nuevo usuario en base de datos (requiere rol ADMIN)")
    public ResponseEntity<UserResponse> createUser(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ManageUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.createUser(jwt, request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Actualizar usuario", description = "Actualiza los datos de un usuario existente por ID (requiere rol ADMIN)")
    public UserResponse updateUser(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @Valid @RequestBody ManageUserRequest request) {
        return userService.updateUser(jwt, id, request);
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Habilitar o deshabilitar usuario", description = "Cambia el estado activo/inactivo de un usuario por ID (requiere rol ADMIN)")
    public UserResponse updateUserStatus(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserStatusRequest request) {
        return userService.updateUserStatus(jwt, id, request.active());
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Eliminar usuario", description = "Elimina un usuario por ID de la base de datos (requiere rol ADMIN)")
    public ResponseEntity<Void> deleteUser(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable Long id) {
        userService.deleteUser(jwt, id);
        return ResponseEntity.noContent().build();
    }
}
