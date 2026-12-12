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
        name = "cloud_spend_items",
        indexes = @Index(name = "idx_cloud_spend_workspace", columnList = "workspace_id, id"))
public class CloudSpendItemEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false, length = 128)
    private String workspaceId;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(nullable = false, length = 60)
    private String category;

    @Column(nullable = false, length = 20)
    private String environment;

    @Column(name = "amount_usd", nullable = false)
    private double amountUsd;

    @Column(name = "waste_usd", nullable = false)
    private double wasteUsd;

    @Column(name = "spend_date", nullable = false, length = 20)
    private String spendDate;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public CloudSpendItemEntity() {
    }

    public CloudSpendItemEntity(
            String workspaceId,
            String name,
            String category,
            String environment,
            double amountUsd,
            double wasteUsd,
            String spendDate) {
        this.workspaceId = workspaceId;
        this.name = name;
        this.category = category;
        this.environment = environment;
        this.amountUsd = amountUsd;
        this.wasteUsd = wasteUsd;
        this.spendDate = spendDate;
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

    public String getName() {
        return name;
    }

    public String getCategory() {
        return category;
    }

    public String getEnvironment() {
        return environment;
    }

    public double getAmountUsd() {
        return amountUsd;
    }

    public double getWasteUsd() {
        return wasteUsd;
    }

    public String getSpendDate() {
        return spendDate;
    }
}
