package com.hackathon.backend.radar.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;

@Entity
@Table(
        name = "radar_finding_statuses",
        uniqueConstraints = @UniqueConstraint(columnNames = {"analysis_id", "finding_rank"}))
public class RadarFindingStatusEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "analysis_id", nullable = false, length = 32)
    private String analysisId;

    @Column(name = "workspace_id", nullable = false, length = 128)
    private String workspaceId;

    @Column(name = "finding_rank", nullable = false)
    private int findingRank;

    @Column(nullable = false, length = 20)
    private String status = "PENDIENTE";

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public RadarFindingStatusEntity() {
    }

    public RadarFindingStatusEntity(String analysisId, String workspaceId, int findingRank, String status) {
        this.analysisId = analysisId;
        this.workspaceId = workspaceId;
        this.findingRank = findingRank;
        this.status = status != null ? status : "PENDIENTE";
    }

    @PrePersist
    @PreUpdate
    protected void touch() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getAnalysisId() {
        return analysisId;
    }

    public String getWorkspaceId() {
        return workspaceId;
    }

    public int getFindingRank() {
        return findingRank;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
