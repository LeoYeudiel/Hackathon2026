package com.hackathon.backend.controller;

import com.hackathon.backend.dto.RegisterUserRequest;
import com.hackathon.backend.dto.UserResponse;
import com.hackathon.backend.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public")
@Tag(name = "Public", description = "Endpoints publicos sin autenticacion")
@SecurityRequirements
public class PublicController {

    private final UserService userService;

    public PublicController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/ping")
    @Operation(summary = "Verificar estado del servicio", description = "Devuelve el estado actual del backend")
    public Map<String, Object> ping() {
        return Map.of(
                "status", "UP",
                "service", "hackathon-backend",
                "timestamp", Instant.now().toString());
    }

    @PostMapping("/register")
    @Operation(summary = "Registrar usuario en BD tras SignUp", description = "Guarda nombre, correo y cognitoSub del usuario recien registrado en AWS Cognito")
    public ResponseEntity<UserResponse> registerUser(@Valid @RequestBody RegisterUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.registerFromSignUp(request));
    }
}
