package com.hackathon.backend.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.hackathon.backend.dto.storage.DownloadedFile;
import com.hackathon.backend.dto.storage.PresignedUploadRequest;
import com.hackathon.backend.dto.storage.PresignedUploadResponse;
import com.hackathon.backend.dto.storage.PresignedUrlResponse;
import com.hackathon.backend.dto.storage.StorageFileResponse;
import com.hackathon.backend.service.S3StorageService;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class StorageControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private S3StorageService s3StorageService;

    @Test
    void storageEndpointsShouldRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/storage/files"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldUploadListPresignDownloadAndDeleteFilesWithJwt() throws Exception {
        var userJwt = jwt().jwt(j -> j.subject("sub-storage-001"));

        StorageFileResponse uploaded = new StorageFileResponse(
                "images/sub-storage-001/banner.png",
                "banner.png",
                "image/png",
                128L,
                "images",
                "https://s3.amazonaws.com/signed-get",
                Instant.now());

        when(s3StorageService.uploadFile(any(), eq("images"), eq("sub-storage-001")))
                .thenReturn(uploaded);
        when(s3StorageService.listFiles("images/"))
                .thenReturn(List.of(uploaded));
        when(s3StorageService.generatePresignedUploadUrl(
                any(PresignedUploadRequest.class), eq("sub-storage-001")))
                .thenReturn(new PresignedUploadResponse(
                        "videos/sub-storage-001/clip.mp4",
                        "https://s3.amazonaws.com/signed-put",
                        "https://s3.amazonaws.com/signed-get",
                        900));
        when(s3StorageService.generatePresignedDownloadUrl("images/sub-storage-001/banner.png"))
                .thenReturn(new PresignedUrlResponse(
                        "images/sub-storage-001/banner.png",
                        "https://s3.amazonaws.com/signed-get",
                        900));
        when(s3StorageService.downloadFile("images/sub-storage-001/banner.png"))
                .thenReturn(new DownloadedFile(
                        "img-bytes".getBytes(StandardCharsets.UTF_8),
                        "image/png",
                        "banner.png"));
        doNothing().when(s3StorageService).deleteFile("images/sub-storage-001/banner.png");

        MockMultipartFile multipartFile = new MockMultipartFile(
                "file", "banner.png", "image/png", "img-bytes".getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/storage/upload")
                        .file(multipartFile)
                        .param("folder", "images")
                        .with(userJwt))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.key").value("images/sub-storage-001/banner.png"))
                .andExpect(jsonPath("$.url").value("https://s3.amazonaws.com/signed-get"));

        mockMvc.perform(get("/api/storage/files").param("prefix", "images/").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].fileName").value("banner.png"));

        mockMvc.perform(post("/api/storage/presigned-upload")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"clip.mp4\",\"contentType\":\"video/mp4\",\"folder\":\"videos\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.uploadUrl").value("https://s3.amazonaws.com/signed-put"));

        mockMvc.perform(get("/api/storage/presigned-url")
                        .param("key", "images/sub-storage-001/banner.png")
                        .with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.url").value("https://s3.amazonaws.com/signed-get"));

        mockMvc.perform(get("/api/storage/download")
                        .param("key", "images/sub-storage-001/banner.png")
                        .with(userJwt))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("banner.png")));

        mockMvc.perform(delete("/api/storage/files")
                        .param("key", "images/sub-storage-001/banner.png")
                        .with(userJwt))
                .andExpect(status().isNoContent());
    }
}
