package com.hackathon.backend.finance.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(
        name = "cloud_budget_allocations",
        indexes = @Index(name = "idx_cloud_alloc_workspace", columnList = "workspace_id, id"))
public class ManualBudgetAllocationEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false, length = 128)
    private String workspaceId;

    @Column(nullable = false, length = 160)
    private String source;

    @Column(name = "amount_usd", nullable = false)
    private double amountUsd;

    @Column(name = "allocation_date", nullable = false, length = 20)
    private String allocationDate;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public ManualBudgetAllocationEntity() {
    }

    public ManualBudgetAllocationEntity(
            String workspaceId,
            String source,
            double amountUsd,
            String allocationDate) {
        this.workspaceId = workspaceId;
        this.source = source;
        this.amountUsd = amountUsd;
        this.allocationDate = allocationDate;
    }

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public String getWorkspaceId() {
        return workspaceId;
    }

    public String getSource() {
        return source;
    }

    public double getAmountUsd() {
        return amountUsd;
    }

    public String getAllocationDate() {
        return allocationDate;
    }
}
