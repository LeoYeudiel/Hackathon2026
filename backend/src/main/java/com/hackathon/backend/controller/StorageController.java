package com.hackathon.backend.controller;

import com.hackathon.backend.dto.storage.DownloadedFile;
import com.hackathon.backend.dto.storage.PresignedUploadRequest;
import com.hackathon.backend.dto.storage.PresignedUploadResponse;
import com.hackathon.backend.dto.storage.PresignedUrlResponse;
import com.hackathon.backend.dto.storage.StorageFileResponse;
import com.hackathon.backend.service.S3StorageService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/storage")
@Tag(name = "Storage (AWS S3)", description = "Gestion de imagenes, videos y archivos en Amazon S3")
public class StorageController {

    private final S3StorageService storageService;

    public StorageController(S3StorageService storageService) {
        this.storageService = storageService;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(
            summary = "Subir archivo a S3",
            description = "Sube una imagen, video o archivo mediante multipart/form-data y devuelve su metadata y URL prefirmada")
    public ResponseEntity<StorageFileResponse> uploadFile(
            @RequestPart("file") MultipartFile file,
            @RequestParam(required = false) String folder,
            @AuthenticationPrincipal Jwt jwt) {
        String ownerId = jwt != null ? jwt.getSubject() : "anonymous";
        StorageFileResponse response = storageService.uploadFile(file, folder, ownerId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/presigned-upload")
    @Operation(
            summary = "Generar URL prefirmada de subida (PUT)",
            description = "Genera una URL prefirmada de Amazon S3 para subir videos o archivos grandes directo desde el frontend")
    public PresignedUploadResponse createPresignedUpload(
            @Valid @RequestBody PresignedUploadRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        String ownerId = jwt != null ? jwt.getSubject() : "anonymous";
        return storageService.generatePresignedUploadUrl(request, ownerId);
    }

    @GetMapping("/files")
    @Operation(
            summary = "Listar archivos en S3",
            description = "Lista los objetos almacenados en el bucket filtrando opcionalmente por prefijo")
    public List<StorageFileResponse> listFiles(@RequestParam(required = false) String prefix) {
        return storageService.listFiles(prefix);
    }

    @GetMapping("/presigned-url")
    @Operation(
            summary = "Obtener URL prefirmada de descarga/visualizacion (GET)",
            description = "Genera una URL temporal firmada para visualizar o descargar un objeto de S3")
    public PresignedUrlResponse getPresignedUrl(@RequestParam String key) {
        return storageService.generatePresignedDownloadUrl(key);
    }

    @GetMapping("/download")
    @Operation(
            summary = "Descargar archivo desde S3",
            description = "Descarga el binario de un objeto almacenado en S3 a traves del backend")
    public ResponseEntity<byte[]> downloadFile(@RequestParam String key) {
        DownloadedFile downloaded = storageService.downloadFile(key);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(downloaded.contentType()));
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(downloaded.fileName(), StandardCharsets.UTF_8)
                .build());

        return new ResponseEntity<>(downloaded.content(), headers, HttpStatus.OK);
    }

    @DeleteMapping("/files")
    @Operation(
            summary = "Eliminar archivo en S3",
            description = "Elimina permanentemente un objeto del bucket S3 a partir de su clave")
    public ResponseEntity<Void> deleteFile(@RequestParam String key) {
        storageService.deleteFile(key);
        return ResponseEntity.noContent().build();
    }
}
