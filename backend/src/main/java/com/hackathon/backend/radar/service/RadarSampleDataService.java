package com.hackathon.backend.radar.service;

import com.hackathon.backend.exception.StorageException;
import com.hackathon.backend.radar.model.DataSourceType;
import java.io.IOException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
public class RadarSampleDataService {

    public SampleDatasetFile loadSampleFile(DataSourceType sourceType) {
        String fileName = switch (sourceType) {
            case INVOICES_CSV -> "facturas_operativas.csv";
            case INVENTORY -> "inventario_insumos.json";
            case ENERGY_LOGISTICS_JSON -> "energia_logistica.json";
        };
        String contentType = switch (sourceType) {
            case INVOICES_CSV -> "text/csv";
            case INVENTORY, ENERGY_LOGISTICS_JSON -> "application/json";
        };

        ClassPathResource resource = new ClassPathResource("sample-data/" + fileName);
        try {
            byte[] bytes = resource.getInputStream().readAllBytes();
            return new SampleDatasetFile(fileName, contentType, bytes);
        } catch (IOException ex) {
            throw new StorageException("No se pudo cargar el archivo de ejemplo: " + fileName, ex);
        }
    }

    public record SampleDatasetFile(String fileName, String contentType, byte[] bytes) {
    }
}
