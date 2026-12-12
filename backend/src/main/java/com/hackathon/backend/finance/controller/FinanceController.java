package com.hackathon.backend.finance.controller;

import com.hackathon.backend.finance.dto.BudgetConfigDto;
import com.hackathon.backend.finance.dto.CloudFinanceSummaryResponse;
import com.hackathon.backend.finance.dto.CloudSpendItemDto;
import com.hackathon.backend.finance.dto.CreateAllocationRequest;
import com.hackathon.backend.finance.dto.CreateCloudSpendRequest;
import com.hackathon.backend.finance.dto.ManualAllocationDto;
import com.hackathon.backend.finance.service.CloudFinanceService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/finance")
@Tag(name = "Cloud Finance", description = "Presupuesto Cloud, partidas de gasto AWS y asignaciones persistidas en BD")
public class FinanceController {

    private final CloudFinanceService financeService;

    public FinanceController(CloudFinanceService financeService) {
        this.financeService = financeService;
    }

    @GetMapping("/summary")
    @Operation(summary = "Obtener resumen completo de Presupuesto Cloud desde BD")
    public CloudFinanceSummaryResponse getSummary(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return financeService.getSummary(resolveWorkspaceId(jwt, workspaceHeader));
    }

    @PutMapping("/budget-config")
    @Operation(summary = "Guardar configuracion de presupuesto y umbrales en BD")
    public BudgetConfigDto saveBudgetConfig(
            @Valid @RequestBody BudgetConfigDto request,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return financeService.saveBudgetConfig(resolveWorkspaceId(jwt, workspaceHeader), request);
    }

    @PostMapping("/spend-items")
    @Operation(summary = "Registrar nueva partida de gasto AWS en BD")
    public ResponseEntity<CloudSpendItemDto> createSpendItem(
            @Valid @RequestBody CreateCloudSpendRequest request,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(financeService.addSpendItem(resolveWorkspaceId(jwt, workspaceHeader), request));
    }

    @DeleteMapping("/spend-items/{id}")
    @Operation(summary = "Eliminar partida de gasto AWS por ID")
    public ResponseEntity<Void> deleteSpendItem(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        financeService.deleteSpendItem(resolveWorkspaceId(jwt, workspaceHeader), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/allocations")
    @Operation(summary = "Registrar credito o asignacion manual al presupuesto Cloud en BD")
    public ResponseEntity<ManualAllocationDto> createAllocation(
            @Valid @RequestBody CreateAllocationRequest request,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(financeService.addAllocation(resolveWorkspaceId(jwt, workspaceHeader), request));
    }

    private String resolveWorkspaceId(Jwt jwt, String workspaceHeader) {
        if (jwt != null && jwt.getSubject() != null && !jwt.getSubject().isBlank()) {
            return jwt.getSubject();
        }
        if (workspaceHeader != null && !workspaceHeader.isBlank()) {
            return workspaceHeader.trim();
        }
        return "demo-local";
    }
}
