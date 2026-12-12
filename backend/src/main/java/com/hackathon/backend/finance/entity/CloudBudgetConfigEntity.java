package com.hackathon.backend.finance.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "cloud_budget_configs")
public class CloudBudgetConfigEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false, unique = true, length = 128)
    private String workspaceId;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(name = "amount_usd", nullable = false)
    private double amountUsd = 165_000.0;

    @Column(nullable = false, length = 20)
    private String frequency = "Mensual";

    @Column(name = "next_reset_day", nullable = false)
    private int nextResetDay = 1;

    @Column(name = "cost_center", nullable = false, length = 150)
    private String costCenter = "Plataforma Cloud AWS • FinOps";

    @Column(name = "warning_threshold_pct", nullable = false)
    private int warningThresholdPct = 80;

    @Column(name = "critical_threshold_pct", nullable = false)
    private int criticalThresholdPct = 100;

    @Column(name = "onboarding_completed", nullable = false)
    private boolean onboardingCompleted = false;

    @Column(name = "selected_sources", length = 500)
    private String selectedSources;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public CloudBudgetConfigEntity() {
    }

    @PrePersist
    @PreUpdate
    protected void touch() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getWorkspaceId() {
        return workspaceId;
    }

    public void setWorkspaceId(String workspaceId) {
        this.workspaceId = workspaceId;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public double getAmountUsd() {
        return amountUsd;
    }

    public void setAmountUsd(double amountUsd) {
        this.amountUsd = amountUsd;
    }

    public String getFrequency() {
        return frequency;
    }

    public void setFrequency(String frequency) {
        this.frequency = frequency;
    }

    public int getNextResetDay() {
        return nextResetDay;
    }

    public void setNextResetDay(int nextResetDay) {
        this.nextResetDay = nextResetDay;
    }

    public String getCostCenter() {
        return costCenter;
    }

    public void setCostCenter(String costCenter) {
        this.costCenter = costCenter;
    }

    public int getWarningThresholdPct() {
        return warningThresholdPct;
    }

    public void setWarningThresholdPct(int warningThresholdPct) {
        this.warningThresholdPct = warningThresholdPct;
    }

    public int getCriticalThresholdPct() {
        return criticalThresholdPct;
    }

    public void setCriticalThresholdPct(int criticalThresholdPct) {
        this.criticalThresholdPct = criticalThresholdPct;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public boolean isOnboardingCompleted() {
        return onboardingCompleted;
    }

    public void setOnboardingCompleted(boolean onboardingCompleted) {
        this.onboardingCompleted = onboardingCompleted;
    }

    public String getSelectedSources() {
        return selectedSources;
    }

    public void setSelectedSources(String selectedSources) {
        this.selectedSources = selectedSources;
    }
}
