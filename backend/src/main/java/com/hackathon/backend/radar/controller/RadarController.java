package com.hackathon.backend.radar.controller;

import com.hackathon.backend.exception.ResourceNotFoundException;
import com.hackathon.backend.radar.dto.LoadDemoRequest;
import com.hackathon.backend.radar.dto.RadarAnalysisHistoryItem;
import com.hackathon.backend.radar.dto.RadarAnalysisResponse;
import com.hackathon.backend.radar.dto.RadarStatusResponse;
import com.hackathon.backend.radar.dto.SourceUploadSummary;
import com.hackathon.backend.radar.dto.UpdateFindingStatusRequest;
import com.hackathon.backend.radar.model.DataSourceType;
import com.hackathon.backend.radar.service.RadarCorrelationService;
import com.hackathon.backend.radar.service.RadarPersistenceService;
import com.hackathon.backend.radar.service.RadarSampleDataService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/radar")
@Tag(name = "Radar FinOps AWS", description = "Ingesta multi-fuente (10 fuentes cloud), streaming 1M+ registros, Athena, Bedrock y persistencia BD")
public class RadarController {

    private final RadarCorrelationService correlationService;
    private final RadarSampleDataService sampleDataService;
    private final RadarPersistenceService persistenceService;

    public RadarController(
            RadarCorrelationService correlationService,
            RadarSampleDataService sampleDataService,
            RadarPersistenceService persistenceService) {
        this.correlationService = correlationService;
        this.sampleDataService = sampleDataService;
        this.persistenceService = persistenceService;
    }

    @GetMapping("/status")
    @Operation(summary = "Estado del pipeline Radar FinOps y las 10 fuentes AWS")
    public RadarStatusResponse getStatus(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return correlationService.getStatus(resolveWorkspaceId(jwt, workspaceHeader));
    }

    @PostMapping(value = "/sources/{sourceType}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Subir una de las 10 fuentes FinOps AWS (CSV o JSON/NDJSON)")
    public ResponseEntity<SourceUploadSummary> uploadSource(
            @PathVariable DataSourceType sourceType,
            @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) throws IOException {
        try (InputStream stream = file.getInputStream()) {
            SourceUploadSummary summary = correlationService.uploadSource(
                    sourceType,
                    file.getOriginalFilename(),
                    file.getContentType(),
                    stream,
                    file.getSize(),
                    resolveWorkspaceId(jwt, workspaceHeader));
            return ResponseEntity.status(HttpStatus.CREATED).body(summary);
        }
    }

    @PostMapping("/demo/load")
    @Operation(summary = "Cargar fuentes de ejemplo (todas o solo las seleccionadas) y detectar anomalías FinOps")
    public RadarAnalysisResponse loadDemoAndAnalyze(
            @RequestBody(required = false) LoadDemoRequest request,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage) {
        return correlationService.loadDemoAndAnalyze(
                resolveWorkspaceId(jwt, workspaceHeader),
                request != null ? request.sources() : null,
                resolveLanguage(acceptLanguage));
    }

    @GetMapping("/demo/download/{sourceType}")
    @Operation(summary = "Descargar dataset de ejemplo FinOps en streaming")
    public ResponseEntity<InputStreamResource> downloadSampleFile(@PathVariable DataSourceType sourceType) {
        var sample = sampleDataService.openSampleStream(sourceType);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(sample.contentType()));
        headers.setContentLength(sample.sizeBytes());
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(sample.fileName(), StandardCharsets.UTF_8)
                .build());
        return new ResponseEntity<>(new InputStreamResource(sample.inputStream()), headers, HttpStatus.OK);
    }

    @PostMapping("/analyze")
    @Operation(summary = "Ejecutar análisis FinOps multi-fuente y generar hallazgos ejecutivos")
    public RadarAnalysisResponse analyze(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage) {
        return correlationService.analyze(
                resolveWorkspaceId(jwt, workspaceHeader),
                resolveLanguage(acceptLanguage));
    }

    @GetMapping("/analysis/latest")
    @Operation(summary = "Obtener el último análisis FinOps ejecutado (desde caché o BD)")
    public RadarAnalysisResponse getLatestAnalysis(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return correlationService.getLatestAnalysis(resolveWorkspaceId(jwt, workspaceHeader))
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Aún no hay análisis ejecutado. Carga las fuentes o inicia la demo."));
    }

    @GetMapping("/analyses")
    @Operation(summary = "Historial de últimos 10 análisis FinOps guardados en BD")
    public List<RadarAnalysisHistoryItem> listAnalyses(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return persistenceService.getHistory(resolveWorkspaceId(jwt, workspaceHeader));
    }

    @GetMapping("/analysis/{analysisId}/findings/status")
    @Operation(summary = "Obtener estados de remediación de hallazgos desde BD")
    public Map<Integer, String> getFindingStatuses(
            @PathVariable String analysisId,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return persistenceService.getFindingStatuses(
                resolveWorkspaceId(jwt, workspaceHeader), analysisId);
    }

    @PatchMapping("/analysis/{analysisId}/findings/{rank}/status")
    @Operation(summary = "Actualizar y persistir en BD el estado de remediación de un hallazgo")
    public Map<Integer, String> updateFindingStatus(
            @PathVariable String analysisId,
            @PathVariable int rank,
            @Valid @RequestBody UpdateFindingStatusRequest request,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return persistenceService.updateFindingStatus(
                resolveWorkspaceId(jwt, workspaceHeader),
                analysisId,
                rank,
                request.status());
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

    private String resolveLanguage(String acceptLanguage) {
        if (acceptLanguage != null && acceptLanguage.trim().toLowerCase().startsWith("en")) {
            return "en";
        }
        return "es";
    }
}
