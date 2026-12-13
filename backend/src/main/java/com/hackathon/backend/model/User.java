package com.hackathon.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * Entidad ORM de usuario vinculada al identificador unico (sub) en AWS Cognito
 * o creada por un administrador desde la gestion de usuarios.
 */
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "cognito_sub", nullable = false, unique = true, length = 128)
    private String cognitoSub;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "full_name", length = 150)
    private String fullName;

    @Column(length = 30)
    private String phone;

    @Column(length = 300)
    private String bio;

    @Column(length = 10)
    private String currency = "USD";

    @Column(length = 5)
    private String language = "es";

    @Column(name = "theme_mode", length = 10)
    private String themeMode = "light";

    @Column(name = "accent_theme", length = 20)
    private String accentTheme = "emerald";

    @Column(name = "custom_accent_hex", length = 10)
    private String customAccentHex = "#10b981";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Role role = Role.USER;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public User() {
    }

    public User(String cognitoSub, String email, String fullName, Role role) {
        this.cognitoSub = cognitoSub;
        this.email = email;
        this.fullName = fullName;
        this.role = role != null ? role : Role.USER;
    }

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
        if (this.currency == null || this.currency.isBlank()) {
            this.currency = "USD";
        }
        if (this.language == null || this.language.isBlank()) {
            this.language = "es";
        }
        if (this.themeMode == null || this.themeMode.isBlank()) {
            this.themeMode = "light";
        }
        if (this.accentTheme == null || this.accentTheme.isBlank()) {
            this.accentTheme = "emerald";
        }
        if (this.customAccentHex == null || this.customAccentHex.isBlank()) {
            this.customAccentHex = "#10b981";
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getCognitoSub() {
        return cognitoSub;
    }

    public void setCognitoSub(String cognitoSub) {
        this.cognitoSub = cognitoSub;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getBio() {
        return bio;
    }

    public void setBio(String bio) {
        this.bio = bio;
    }

    public String getCurrency() {
        return currency;
    }

    public void setCurrency(String currency) {
        this.currency = currency;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getThemeMode() {
        return themeMode;
    }

    public void setThemeMode(String themeMode) {
        this.themeMode = themeMode;
    }

    public String getAccentTheme() {
        return accentTheme;
    }

    public void setAccentTheme(String accentTheme) {
        this.accentTheme = accentTheme;
    }

    public String getCustomAccentHex() {
        return customAccentHex;
    }

    public void setCustomAccentHex(String customAccentHex) {
        this.customAccentHex = customAccentHex;
    }

    public Role getRole() {
        return role;
    }

    public void setRole(Role role) {
        this.role = role;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
