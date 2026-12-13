package com.hackathon.backend.radar.repository;

import com.hackathon.backend.radar.entity.RadarAnalysisEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RadarAnalysisRepository extends JpaRepository<RadarAnalysisEntity, Long> {

    Optional<RadarAnalysisEntity> findTopByWorkspaceIdOrderByAnalyzedAtDesc(String workspaceId);

    List<RadarAnalysisEntity> findTop10ByWorkspaceIdOrderByAnalyzedAtDesc(String workspaceId);

    boolean existsByWorkspaceId(String workspaceId);

    boolean existsByAnalysisIdAndWorkspaceId(String analysisId, String workspaceId);
}
