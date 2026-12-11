package com.hackathon.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.hackathon.backend.config.AwsS3Properties;
import com.hackathon.backend.dto.storage.DownloadedFile;
import com.hackathon.backend.dto.storage.PresignedUploadRequest;
import com.hackathon.backend.dto.storage.PresignedUploadResponse;
import com.hackathon.backend.dto.storage.PresignedUrlResponse;
import com.hackathon.backend.dto.storage.StorageFileResponse;
import com.hackathon.backend.exception.InvalidFileException;
import com.hackathon.backend.exception.ResourceNotFoundException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectResponse;
import software.amazon.awssdk.services.s3.model.S3Object;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

@ExtendWith(MockitoExtension.class)
class S3StorageServiceTest {

    @Mock
    private S3Client s3Client;

    @Mock
    private S3Presigner s3Presigner;

    private AwsS3Properties properties;
    private S3StorageService service;

    @BeforeEach
    void setUp() {
        properties = new AwsS3Properties();
        properties.setBucket("hackathon-test-bucket");
        properties.setRegion("us-east-1");
        properties.setPresignedUrlExpirationMinutes(15);
        properties.setMaxFileSizeMb(10);
        service = new S3StorageService(s3Client, s3Presigner, properties);
    }

    @Test
    void uploadFileShouldUploadImageAndReturnPresignedUrl() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "avatar.png", "image/png", "png-content".getBytes(StandardCharsets.UTF_8));

        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class)))
                .thenReturn(PutObjectResponse.builder().build());

        PresignedGetObjectRequest presignedGet = mock(PresignedGetObjectRequest.class);
        when(presignedGet.url())
                .thenReturn(URI.create("https://hackathon-test-bucket.s3.amazonaws.com/images/sub/avatar.png").toURL());
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(presignedGet);

        StorageFileResponse response = service.uploadFile(file, null, "user-123");

        assertThat(response.key()).startsWith("images/user-123/");
        assertThat(response.fileName()).isEqualTo("avatar.png");
        assertThat(response.folder()).isEqualTo("images");
        assertThat(response.contentType()).isEqualTo("image/png");
        assertThat(response.url()).contains("hackathon-test-bucket");
        verify(s3Client).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void uploadFileShouldRejectUnsupportedMimeType() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "script.exe", "application/x-msdownload", "binary".getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> service.uploadFile(file, "files", "user-123"))
                .isInstanceOf(InvalidFileException.class)
                .hasMessageContaining("Tipo de archivo no permitido");
    }

    @Test
    void generatePresignedUrlsShouldValidateAndReturnUrls() throws Exception {
        PresignedPutObjectRequest presignedPut = mock(PresignedPutObjectRequest.class);
        when(presignedPut.url())
                .thenReturn(URI.create("https://hackathon-test-bucket.s3.amazonaws.com/videos/put-signed").toURL());
        when(s3Presigner.presignPutObject(any(PutObjectPresignRequest.class))).thenReturn(presignedPut);

        PresignedGetObjectRequest presignedGet = mock(PresignedGetObjectRequest.class);
        when(presignedGet.url())
                .thenReturn(URI.create("https://hackathon-test-bucket.s3.amazonaws.com/videos/get-signed").toURL());
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(presignedGet);

        PresignedUploadResponse uploadResp = service.generatePresignedUploadUrl(
                new PresignedUploadRequest("demo.mp4", "video/mp4", null),
                "user-1");

        assertThat(uploadResp.key()).startsWith("videos/user-1/");
        assertThat(uploadResp.uploadUrl()).contains("put-signed");
        assertThat(uploadResp.downloadUrl()).contains("get-signed");
        assertThat(uploadResp.expiresInSeconds()).isEqualTo(900);

        PresignedUrlResponse downloadResp = service.generatePresignedDownloadUrl("videos/user-1/demo.mp4");
        assertThat(downloadResp.url()).contains("get-signed");
    }

    @Test
    void invalidKeyWithPathTraversalShouldThrowInvalidFileException() {
        assertThatThrownBy(() -> service.generatePresignedDownloadUrl("../secret.txt"))
                .isInstanceOf(InvalidFileException.class);
        assertThatThrownBy(() -> service.deleteFile("/etc/passwd"))
                .isInstanceOf(InvalidFileException.class);
    }

    @Test
    void downloadFileShouldReturnBytesAndHandleMissingKey() {
        byte[] bytes = "hello-pdf".getBytes(StandardCharsets.UTF_8);
        GetObjectResponse objectResponse = GetObjectResponse.builder().contentType("application/pdf").build();
        when(s3Client.getObjectAsBytes(any(GetObjectRequest.class)))
                .thenReturn(ResponseBytes.fromByteArray(objectResponse, bytes));

        DownloadedFile downloaded = service.downloadFile("files/user-1/12345678-1234-1234-1234-123456789012_doc.pdf");
        assertThat(downloaded.content()).isEqualTo(bytes);
        assertThat(downloaded.contentType()).isEqualTo("application/pdf");
        assertThat(downloaded.fileName()).isEqualTo("doc.pdf");

        when(s3Client.getObjectAsBytes(any(GetObjectRequest.class)))
                .thenThrow(NoSuchKeyException.builder().message("Missing").build());

        assertThatThrownBy(() -> service.downloadFile("files/user-1/missing.pdf"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void listAndDeleteFilesShouldInvokeS3Client() throws Exception {
        S3Object obj = S3Object.builder()
                .key("images/u1/12345678-1234-1234-1234-123456789012_photo.jpg")
                .size(2048L)
                .lastModified(Instant.now())
                .build();

        when(s3Client.listObjectsV2(any(ListObjectsV2Request.class)))
                .thenReturn(ListObjectsV2Response.builder().contents(obj).build());

        PresignedGetObjectRequest presignedGet = mock(PresignedGetObjectRequest.class);
        when(presignedGet.url())
                .thenReturn(URI.create("https://hackathon-test-bucket.s3.amazonaws.com/images/photo.jpg").toURL());
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(presignedGet);

        List<StorageFileResponse> files = service.listFiles("images/");
        assertThat(files).hasSize(1);
        assertThat(files.get(0).fileName()).isEqualTo("photo.jpg");

        service.deleteFile(obj.key());
        verify(s3Client).deleteObject(any(DeleteObjectRequest.class));
    }
}
