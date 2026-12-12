package com.hackathon.backend.radar.repository;

import com.hackathon.backend.radar.entity.RadarFindingStatusEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RadarFindingStatusRepository extends JpaRepository<RadarFindingStatusEntity, Long> {

    List<RadarFindingStatusEntity> findByAnalysisId(String analysisId);

    Optional<RadarFindingStatusEntity> findByAnalysisIdAndFindingRank(String analysisId, int findingRank);
}
