package com.hackathon.backend.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public")
@Tag(name = "Public", description = "Endpoints publicos sin autenticacion")
@SecurityRequirements
public class PublicController {

    @GetMapping("/ping")
    @Operation(summary = "Verificar estado del servicio", description = "Devuelve el estado actual del backend")
    public Map<String, Object> ping() {
        return Map.of(
                "status", "UP",
                "service", "hackathon-backend",
                "timestamp", Instant.now().toString());
    }
}
