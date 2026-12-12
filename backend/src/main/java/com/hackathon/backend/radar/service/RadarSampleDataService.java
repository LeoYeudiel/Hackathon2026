package com.hackathon.backend.radar.service;

import com.hackathon.backend.config.AwsRadarProperties;
import com.hackathon.backend.exception.StorageException;
import com.hackathon.backend.radar.model.DataSourceType;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
public class RadarSampleDataService {

    private final AwsRadarProperties radarProperties;

    public RadarSampleDataService(AwsRadarProperties radarProperties) {
        this.radarProperties = radarProperties;
    }

    public SampleDatasetStream openSampleStream(DataSourceType sourceType) {
        String fileName = sourceType.getSampleFileName();
        if (!radarProperties.isUseCompactSampleData()) {
            Path externalPath = Path.of(radarProperties.getSampleDataDir(), fileName).normalize();
            if (Files.isRegularFile(externalPath)) {
                try {
                    long size = Files.size(externalPath);
                    InputStream stream = Files.newInputStream(externalPath);
                    return new SampleDatasetStream(fileName, "text/csv", size, stream, true);
                } catch (IOException ex) {
                    throw new StorageException("No se pudo abrir dataset en disco: " + externalPath, ex);
                }
            }
        }

        ClassPathResource resource = new ClassPathResource("sample-data/" + fileName);
        try {
            long size = resource.contentLength();
            return new SampleDatasetStream(fileName, "text/csv", size, resource.getInputStream(), false);
        } catch (IOException ex) {
            throw new StorageException("No se pudo cargar el archivo de ejemplo: " + fileName, ex);
        }
    }

    public record SampleDatasetStream(
            String fileName,
            String contentType,
            long sizeBytes,
            InputStream inputStream,
            boolean fullScaleExternal) {
    }
}
