package com.hackathon.backend.model;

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
        name = "user_activities",
        indexes = @Index(name = "idx_user_activities_workspace_created", columnList = "workspace_id, created_at"))
public class UserActivity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false, length = 128)
    private String workspaceId;

    @Column(nullable = false, length = 150)
    private String action;

    @Column(nullable = false, length = 300)
    private String detail;

    @Column(nullable = false, length = 120)
    private String device = "Web App • AWS FinOps";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public UserActivity() {
    }

    public UserActivity(String workspaceId, String action, String detail, String device) {
        this.workspaceId = workspaceId;
        this.action = action;
        this.detail = detail;
        if (device != null && !device.isBlank()) {
            this.device = device;
        }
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

    public String getAction() {
        return action;
    }

    public String getDetail() {
        return detail;
    }

    public String getDevice() {
        return device;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
