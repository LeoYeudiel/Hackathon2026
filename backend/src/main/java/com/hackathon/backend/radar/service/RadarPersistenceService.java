package com.hackathon.backend.radar.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hackathon.backend.exception.ResourceNotFoundException;
import com.hackathon.backend.radar.dto.ExecutiveFinding;
import com.hackathon.backend.radar.dto.RadarAnalysisHistoryItem;
import com.hackathon.backend.radar.dto.RadarAnalysisResponse;
import com.hackathon.backend.radar.entity.RadarAnalysisEntity;
import com.hackathon.backend.radar.entity.RadarFindingStatusEntity;
import com.hackathon.backend.radar.repository.RadarAnalysisRepository;
import com.hackathon.backend.radar.repository.RadarFindingStatusRepository;
import com.hackathon.backend.service.UserActivityService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RadarPersistenceService {

    private static final Logger log = LoggerFactory.getLogger(RadarPersistenceService.class);

    private final RadarAnalysisRepository analysisRepository;
    private final RadarFindingStatusRepository findingStatusRepository;
    private final UserActivityService activityService;
    private final ObjectMapper objectMapper;

    public RadarPersistenceService(
            RadarAnalysisRepository analysisRepository,
            RadarFindingStatusRepository findingStatusRepository,
            UserActivityService activityService,
            ObjectMapper objectMapper) {
        this.analysisRepository = analysisRepository;
        this.findingStatusRepository = findingStatusRepository;
        this.activityService = activityService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public void saveAnalysis(String workspaceId, RadarAnalysisResponse response) {
        try {
            RadarAnalysisEntity entity = new RadarAnalysisEntity();
            entity.setAnalysisId(response.analysisId());
            entity.setWorkspaceId(workspaceId);
            entity.setAnalyzedAt(response.analyzedAt());
            entity.setExecutionEngine(truncate(response.executionEngine(), 200));
            entity.setUsedAthena(response.usedAthena());
            entity.setUsedBedrock(response.usedBedrock());
            entity.setTotalCloudSpendUsd(response.kpis().totalCloudSpendUsd());
            entity.setEstimatedWasteUsd(response.kpis().estimatedWasteUsd());
            entity.setWastePercentage(response.kpis().wastePercentage());
            entity.setAnnualizedSavingsUsd(response.kpis().annualizedSavingsUsd());
            entity.setUntaggedSpendUsd(response.kpis().untaggedSpendUsd());
            entity.setTotalRecordsAnalyzed(response.kpis().totalRecordsAnalyzed());
            entity.setResourcesEvaluated(response.kpis().resourcesEvaluated());
            entity.setAnomaliesDetectedCount(response.kpis().anomaliesDetectedCount());
            entity.setPayloadJson(objectMapper.writeValueAsString(response));
            analysisRepository.save(entity);

            for (ExecutiveFinding finding : response.topFindings()) {
                if (findingStatusRepository
                        .findByAnalysisIdAndWorkspaceIdAndFindingRank(
                                response.analysisId(), workspaceId, finding.rank())
                        .isEmpty()) {
                    findingStatusRepository.save(new RadarFindingStatusEntity(
                            response.analysisId(),
                            workspaceId,
                            finding.rank(),
                            "PENDIENTE"));
                }
            }

            activityService.record(
                    workspaceId,
                    "Análisis FinOps ejecutado (" + response.analysisId() + ")",
                    String.format(
                            "%d registros procesados • Fuga detectada $%.0f USD",
                            response.kpis().totalRecordsAnalyzed(),
                            response.kpis().estimatedWasteUsd()),
                    response.usedBedrock() ? "Athena + Bedrock" : "Motor FinOps");
        } catch (Exception ex) {
            log.warn("No se pudo persistir el analisis FinOps {} en BD: {}",
                    response.analysisId(), ex.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public Optional<RadarAnalysisResponse> findLatestAnalysis(String workspaceId) {
        return analysisRepository.findTopByWorkspaceIdOrderByAnalyzedAtDesc(workspaceId)
                .flatMap(entity -> {
                    try {
                        return Optional.of(
                                objectMapper.readValue(entity.getPayloadJson(), RadarAnalysisResponse.class));
                    } catch (Exception ex) {
                        log.warn("Error deserializando payloadJson de {}: {}",
                                entity.getAnalysisId(), ex.getMessage());
                        return Optional.empty();
                    }
                });
    }

    @Transactional(readOnly = true)
    public boolean hasLatestAnalysis(String workspaceId) {
        return analysisRepository.existsByWorkspaceId(workspaceId);
    }

    @Transactional(readOnly = true)
    public List<RadarAnalysisHistoryItem> getHistory(String workspaceId) {
        return analysisRepository.findTop10ByWorkspaceIdOrderByAnalyzedAtDesc(workspaceId).stream()
                .map(RadarAnalysisHistoryItem::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<Integer, String> getFindingStatuses(String workspaceId, String analysisId) {
        if (!analysisRepository.existsByAnalysisIdAndWorkspaceId(analysisId, workspaceId)) {
            throw new ResourceNotFoundException(
                    "Análisis FinOps no encontrado para el usuario actual: " + analysisId);
        }
        Map<Integer, String> result = new LinkedHashMap<>();
        for (RadarFindingStatusEntity item :
                findingStatusRepository.findByAnalysisIdAndWorkspaceId(analysisId, workspaceId)) {
            result.put(item.getFindingRank(), item.getStatus());
        }
        return result;
    }

    @Transactional
    public Map<Integer, String> updateFindingStatus(
            String workspaceId,
            String analysisId,
            int rank,
            String status) {
        if (!analysisRepository.existsByAnalysisIdAndWorkspaceId(analysisId, workspaceId)) {
            throw new ResourceNotFoundException(
                    "Análisis FinOps no encontrado para el usuario actual: " + analysisId);
        }
        RadarFindingStatusEntity entity = findingStatusRepository
                .findByAnalysisIdAndWorkspaceIdAndFindingRank(analysisId, workspaceId, rank)
                .orElseGet(() -> new RadarFindingStatusEntity(analysisId, workspaceId, rank, status));
        entity.setStatus(status);
        findingStatusRepository.save(entity);

        activityService.record(
                workspaceId,
                "Remediación hallazgo #" + rank,
                "Análisis " + analysisId + " actualizado a estado " + status,
                "Radar FinOps");

        return getFindingStatuses(workspaceId, analysisId);
    }

    private String truncate(String value, int maxLen) {
        if (value == null) {
            return "";
        }
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }
}
