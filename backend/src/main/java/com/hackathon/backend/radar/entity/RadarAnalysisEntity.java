package com.hackathon.backend.radar.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(
        name = "radar_analyses",
        indexes = @Index(name = "idx_radar_analyses_ws_date", columnList = "workspace_id, analyzed_at"))
public class RadarAnalysisEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "analysis_id", nullable = false, unique = true, length = 32)
    private String analysisId;

    @Column(name = "workspace_id", nullable = false, length = 128)
    private String workspaceId;

    @Column(name = "analyzed_at", nullable = false)
    private Instant analyzedAt;

    @Column(name = "execution_engine", nullable = false, length = 200)
    private String executionEngine;

    @Column(name = "used_athena", nullable = false)
    private boolean usedAthena;

    @Column(name = "used_bedrock", nullable = false)
    private boolean usedBedrock;

    @Column(name = "total_cloud_spend_usd", nullable = false)
    private double totalCloudSpendUsd;

    @Column(name = "estimated_waste_usd", nullable = false)
    private double estimatedWasteUsd;

    @Column(name = "waste_percentage", nullable = false)
    private double wastePercentage;

    @Column(name = "annualized_savings_usd", nullable = false)
    private double annualizedSavingsUsd;

    @Column(name = "untagged_spend_usd", nullable = false)
    private double untaggedSpendUsd;

    @Column(name = "total_records_analyzed", nullable = false)
    private long totalRecordsAnalyzed;

    @Column(name = "resources_evaluated", nullable = false)
    private int resourcesEvaluated;

    @Column(name = "anomalies_detected_count", nullable = false)
    private int anomaliesDetectedCount;

    @Column(name = "payload_json", columnDefinition = "LONGTEXT", nullable = false)
    private String payloadJson;

    public RadarAnalysisEntity() {
    }

    public Long getId() {
        return id;
    }

    public String getAnalysisId() {
        return analysisId;
    }

    public void setAnalysisId(String analysisId) {
        this.analysisId = analysisId;
    }

    public String getWorkspaceId() {
        return workspaceId;
    }

    public void setWorkspaceId(String workspaceId) {
        this.workspaceId = workspaceId;
    }

    public Instant getAnalyzedAt() {
        return analyzedAt;
    }

    public void setAnalyzedAt(Instant analyzedAt) {
        this.analyzedAt = analyzedAt;
    }

    public String getExecutionEngine() {
        return executionEngine;
    }

    public void setExecutionEngine(String executionEngine) {
        this.executionEngine = executionEngine;
    }

    public boolean isUsedAthena() {
        return usedAthena;
    }

    public void setUsedAthena(boolean usedAthena) {
        this.usedAthena = usedAthena;
    }

    public boolean isUsedBedrock() {
        return usedBedrock;
    }

    public void setUsedBedrock(boolean usedBedrock) {
        this.usedBedrock = usedBedrock;
    }

    public double getTotalCloudSpendUsd() {
        return totalCloudSpendUsd;
    }

    public void setTotalCloudSpendUsd(double totalCloudSpendUsd) {
        this.totalCloudSpendUsd = totalCloudSpendUsd;
    }

    public double getEstimatedWasteUsd() {
        return estimatedWasteUsd;
    }

    public void setEstimatedWasteUsd(double estimatedWasteUsd) {
        this.estimatedWasteUsd = estimatedWasteUsd;
    }

    public double getWastePercentage() {
        return wastePercentage;
    }

    public void setWastePercentage(double wastePercentage) {
        this.wastePercentage = wastePercentage;
    }

    public double getAnnualizedSavingsUsd() {
        return annualizedSavingsUsd;
    }

    public void setAnnualizedSavingsUsd(double annualizedSavingsUsd) {
        this.annualizedSavingsUsd = annualizedSavingsUsd;
    }

    public double getUntaggedSpendUsd() {
        return untaggedSpendUsd;
    }

    public void setUntaggedSpendUsd(double untaggedSpendUsd) {
        this.untaggedSpendUsd = untaggedSpendUsd;
    }

    public long getTotalRecordsAnalyzed() {
        return totalRecordsAnalyzed;
    }

    public void setTotalRecordsAnalyzed(long totalRecordsAnalyzed) {
        this.totalRecordsAnalyzed = totalRecordsAnalyzed;
    }

    public int getResourcesEvaluated() {
        return resourcesEvaluated;
    }

    public void setResourcesEvaluated(int resourcesEvaluated) {
        this.resourcesEvaluated = resourcesEvaluated;
    }

    public int getAnomaliesDetectedCount() {
        return anomaliesDetectedCount;
    }

    public void setAnomaliesDetectedCount(int anomaliesDetectedCount) {
        this.anomaliesDetectedCount = anomaliesDetectedCount;
    }

    public String getPayloadJson() {
        return payloadJson;
    }

    public void setPayloadJson(String payloadJson) {
        this.payloadJson = payloadJson;
    }
}
