package com.hackathon.backend.service;

import com.hackathon.backend.config.AwsS3Properties;
import com.hackathon.backend.dto.storage.DownloadedFile;
import com.hackathon.backend.dto.storage.PresignedUploadRequest;
import com.hackathon.backend.dto.storage.PresignedUploadResponse;
import com.hackathon.backend.dto.storage.PresignedUrlResponse;
import com.hackathon.backend.dto.storage.StorageFileResponse;
import com.hackathon.backend.exception.InvalidFileException;
import com.hackathon.backend.exception.ResourceNotFoundException;
import com.hackathon.backend.exception.StorageException;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Object;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

@Service
public class S3StorageService {

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;
    private final AwsS3Properties properties;

    public S3StorageService(
            S3Client s3Client,
            S3Presigner s3Presigner,
            AwsS3Properties properties) {
        this.s3Client = s3Client;
        this.s3Presigner = s3Presigner;
        this.properties = properties;
    }

    public StorageFileResponse uploadFile(MultipartFile file, String folder, String ownerId) {
        if (file == null || file.isEmpty()) {
            throw new InvalidFileException("El archivo es obligatorio y no puede estar vacio");
        }

        long maxBytes = properties.getMaxFileSizeMb() * 1024L * 1024L;
        if (file.getSize() > maxBytes) {
            throw new InvalidFileException(
                    "El archivo excede el tamano maximo permitido de " + properties.getMaxFileSizeMb() + " MB");
        }

        String contentType = normalizeContentType(file.getContentType());
        validateContentType(contentType);

        String originalName = sanitizeFileName(file.getOriginalFilename());
        String targetFolder = resolveFolder(folder, contentType);
        String key = buildObjectKey(targetFolder, ownerId, originalName);

        try {
            PutObjectRequest putRequest = PutObjectRequest.builder()
                    .bucket(properties.getBucket())
                    .key(key)
                    .contentType(contentType)
                    .contentLength(file.getSize())
                    .build();

            s3Client.putObject(putRequest, RequestBody.fromInputStream(file.getInputStream(), file.getSize()));
        } catch (IOException ex) {
            throw new StorageException("No se pudo leer el contenido del archivo a subir", ex);
        } catch (SdkException ex) {
            throw new StorageException("Error al subir el archivo a Amazon S3", ex);
        }

        String presignedUrl = createPresignedGetUrl(key);
        return new StorageFileResponse(
                key,
                originalName,
                contentType,
                file.getSize(),
                targetFolder,
                presignedUrl,
                Instant.now());
    }

    public PresignedUploadResponse generatePresignedUploadUrl(PresignedUploadRequest request, String ownerId) {
        String contentType = normalizeContentType(request.contentType());
        validateContentType(contentType);

        String safeName = sanitizeFileName(request.fileName());
        String targetFolder = resolveFolder(request.folder(), contentType);
        String key = buildObjectKey(targetFolder, ownerId, safeName);
        Duration expiration = Duration.ofMinutes(properties.getPresignedUrlExpirationMinutes());

        try {
            PutObjectRequest putRequest = PutObjectRequest.builder()
                    .bucket(properties.getBucket())
                    .key(key)
                    .contentType(contentType)
                    .build();

            PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
                    .signatureDuration(expiration)
                    .putObjectRequest(putRequest)
                    .build();

            PresignedPutObjectRequest presignedPut = s3Presigner.presignPutObject(presignRequest);
            String downloadUrl = createPresignedGetUrl(key);

            return new PresignedUploadResponse(
                    key,
                    presignedPut.url().toString(),
                    downloadUrl,
                    expiration.toSeconds());
        } catch (SdkException ex) {
            throw new StorageException("No se pudo generar la URL prefirmada de subida en S3", ex);
        }
    }

    public PresignedUrlResponse generatePresignedDownloadUrl(String key) {
        String validKey = validateKey(key);
        Duration expiration = Duration.ofMinutes(properties.getPresignedUrlExpirationMinutes());
        String url = createPresignedGetUrl(validKey);
        return new PresignedUrlResponse(validKey, url, expiration.toSeconds());
    }

    public DownloadedFile downloadFile(String key) {
        String validKey = validateKey(key);
        try {
            GetObjectRequest getRequest = GetObjectRequest.builder()
                    .bucket(properties.getBucket())
                    .key(validKey)
                    .build();

            ResponseBytes<GetObjectResponse> responseBytes = s3Client.getObjectAsBytes(getRequest);
            String contentType = normalizeContentType(responseBytes.response().contentType());
            String fileName = extractFileName(validKey);

            return new DownloadedFile(responseBytes.asByteArray(), contentType, fileName);
        } catch (NoSuchKeyException ex) {
            throw new ResourceNotFoundException("No se encontro el archivo en S3 con clave: " + validKey);
        } catch (SdkException ex) {
            throw new StorageException("Error al descargar el archivo desde Amazon S3", ex);
        }
    }

    public List<StorageFileResponse> listFiles(String prefix) {
        String sanitizedPrefix = sanitizePrefix(prefix);
        try {
            ListObjectsV2Request.Builder requestBuilder = ListObjectsV2Request.builder()
                    .bucket(properties.getBucket())
                    .maxKeys(200);

            if (!sanitizedPrefix.isEmpty()) {
                requestBuilder.prefix(sanitizedPrefix);
            }

            ListObjectsV2Response response = s3Client.listObjectsV2(requestBuilder.build());
            if (!response.hasContents()) {
                return List.of();
            }

            return response.contents().stream()
                    .filter(obj -> obj.key() != null && !obj.key().endsWith("/"))
                    .map(this::toFileResponse)
                    .toList();
        } catch (SdkException ex) {
            throw new StorageException("Error al listar archivos desde Amazon S3", ex);
        }
    }

    public void deleteFile(String key) {
        String validKey = validateKey(key);
        try {
            DeleteObjectRequest deleteRequest = DeleteObjectRequest.builder()
                    .bucket(properties.getBucket())
                    .key(validKey)
                    .build();
            s3Client.deleteObject(deleteRequest);
        } catch (SdkException ex) {
            throw new StorageException("Error al eliminar el archivo en Amazon S3", ex);
        }
    }

    private StorageFileResponse toFileResponse(S3Object obj) {
        String key = obj.key();
        String fileName = extractFileName(key);
        String folder = extractFolder(key);
        String url = createPresignedGetUrl(key);
        long size = obj.size() != null ? obj.size() : 0L;
        return new StorageFileResponse(key, fileName, null, size, folder, url, obj.lastModified());
    }

    private String createPresignedGetUrl(String key) {
        try {
            GetObjectRequest getRequest = GetObjectRequest.builder()
                    .bucket(properties.getBucket())
                    .key(key)
                    .build();

            GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                    .signatureDuration(Duration.ofMinutes(properties.getPresignedUrlExpirationMinutes()))
                    .getObjectRequest(getRequest)
                    .build();

            PresignedGetObjectRequest presignedGet = s3Presigner.presignGetObject(presignRequest);
            return presignedGet.url().toString();
        } catch (SdkException ex) {
            throw new StorageException("No se pudo generar la URL prefirmada de descarga en S3", ex);
        }
    }

    private void validateContentType(String contentType) {
        boolean allowed = properties.getAllowedContentTypes().stream().anyMatch(rule -> {
            String normalizedRule = rule.toLowerCase(Locale.ROOT);
            if (normalizedRule.endsWith("/") || normalizedRule.endsWith(".")) {
                return contentType.startsWith(normalizedRule);
            }
            return contentType.equals(normalizedRule);
        });

        if (!allowed) {
            throw new InvalidFileException("Tipo de archivo no permitido: " + contentType);
        }
    }

    private String normalizeContentType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return "application/octet-stream";
        }
        return contentType.trim().toLowerCase(Locale.ROOT);
    }

    private String resolveFolder(String folder, String contentType) {
        if (folder != null && !folder.isBlank()) {
            String cleaned = folder.trim().replaceAll("[^a-zA-Z0-9_-]", "");
            if (!cleaned.isEmpty()) {
                return cleaned;
            }
        }
        if (contentType.startsWith("image/")) {
            return "images";
        }
        if (contentType.startsWith("video/")) {
            return "videos";
        }
        return "files";
    }

    private String sanitizeFileName(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            return "file";
        }
        String baseName = originalFilename.replace('\\', '/');
        int lastSlash = baseName.lastIndexOf('/');
        if (lastSlash >= 0) {
            baseName = baseName.substring(lastSlash + 1);
        }
        String sanitized = baseName.replaceAll("[^a-zA-Z0-9._-]", "_");
        return sanitized.isBlank() ? "file" : sanitized;
    }

    private String buildObjectKey(String folder, String ownerId, String fileName) {
        String safeOwner = (ownerId == null || ownerId.isBlank())
                ? "anonymous"
                : ownerId.trim().replaceAll("[^a-zA-Z0-9_-]", "_");
        return folder + "/" + safeOwner + "/" + UUID.randomUUID() + "_" + fileName;
    }

    private String validateKey(String key) {
        if (key == null || key.isBlank() || key.contains("..") || key.startsWith("/")) {
            throw new InvalidFileException("La clave del objeto S3 es invalida");
        }
        return key.trim();
    }

    private String sanitizePrefix(String prefix) {
        if (prefix == null || prefix.isBlank()) {
            return "";
        }
        String trimmed = prefix.trim();
        if (trimmed.contains("..") || trimmed.startsWith("/")) {
            throw new InvalidFileException("El prefijo de busqueda en S3 es invalido");
        }
        return trimmed;
    }

    private String extractFileName(String key) {
        int slashIdx = key.lastIndexOf('/');
        String segment = slashIdx >= 0 ? key.substring(slashIdx + 1) : key;
        int underscoreIdx = segment.indexOf('_');
        if (underscoreIdx == 36 && segment.length() > 37) {
            return segment.substring(37);
        }
        return segment;
    }

    private String extractFolder(String key) {
        int slashIdx = key.indexOf('/');
        return slashIdx > 0 ? key.substring(0, slashIdx) : "files";
    }
}
