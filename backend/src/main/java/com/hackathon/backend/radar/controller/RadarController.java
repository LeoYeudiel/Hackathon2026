package com.hackathon.backend.radar.controller;

import com.hackathon.backend.exception.ResourceNotFoundException;
import com.hackathon.backend.radar.dto.RadarAnalysisResponse;
import com.hackathon.backend.radar.dto.RadarStatusResponse;
import com.hackathon.backend.radar.dto.SourceUploadSummary;
import com.hackathon.backend.radar.model.DataSourceType;
import com.hackathon.backend.radar.service.RadarCorrelationService;
import com.hackathon.backend.radar.service.RadarSampleDataService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/radar")
@Tag(name = "Radar de Fugas Silenciosas", description = "Ingesta multi-fuente, cruce S3/Glue/Athena y hallazgos con Amazon Bedrock")
public class RadarController {

    private final RadarCorrelationService correlationService;
    private final RadarSampleDataService sampleDataService;

    public RadarController(
            RadarCorrelationService correlationService,
            RadarSampleDataService sampleDataService) {
        this.correlationService = correlationService;
        this.sampleDataService = sampleDataService;
    }

    @GetMapping("/status")
    @Operation(summary = "Estado del pipeline Radar y fuentes cargadas")
    public RadarStatusResponse getStatus(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return correlationService.getStatus(resolveWorkspaceId(jwt, workspaceHeader));
    }

    @PostMapping(value = "/sources/{sourceType}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Subir una de las 3 fuentes operativas (CSV o JSON)")
    public ResponseEntity<SourceUploadSummary> uploadSource(
            @PathVariable DataSourceType sourceType,
            @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) throws IOException {
        SourceUploadSummary summary = correlationService.uploadSource(
                sourceType,
                file.getOriginalFilename(),
                file.getContentType(),
                file.getBytes(),
                resolveWorkspaceId(jwt, workspaceHeader));
        return ResponseEntity.status(HttpStatus.CREATED).body(summary);
    }

    @PostMapping("/demo/load")
    @Operation(summary = "Cargar los 3 datasets de ejemplo y ejecutar análisis cruzado")
    public RadarAnalysisResponse loadDemoAndAnalyze(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return correlationService.loadDemoAndAnalyze(resolveWorkspaceId(jwt, workspaceHeader));
    }

    @GetMapping("/demo/download/{sourceType}")
    @Operation(summary = "Descargar dataset de ejemplo (CSV o JSON) para pruebas")
    public ResponseEntity<byte[]> downloadSampleFile(@PathVariable DataSourceType sourceType) {
        var sample = sampleDataService.loadSampleFile(sourceType);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(sample.contentType()));
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(sample.fileName(), StandardCharsets.UTF_8)
                .build());
        return new ResponseEntity<>(sample.bytes(), headers, HttpStatus.OK);
    }

    @PostMapping("/analyze")
    @Operation(summary = "Ejecutar cruce multi-fuente y generar Top 3 hallazgos ejecutivos")
    public RadarAnalysisResponse analyze(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return correlationService.analyze(resolveWorkspaceId(jwt, workspaceHeader));
    }

    @GetMapping("/analysis/latest")
    @Operation(summary = "Obtener el último análisis ejecutado")
    public RadarAnalysisResponse getLatestAnalysis(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Workspace-Id", required = false) String workspaceHeader) {
        return correlationService.getLatestAnalysis(resolveWorkspaceId(jwt, workspaceHeader))
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Aún no hay análisis ejecutado. Carga las fuentes o inicia la demo."));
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
