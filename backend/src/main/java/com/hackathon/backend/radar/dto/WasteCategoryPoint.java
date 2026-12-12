package com.hackathon.backend.radar.dto;

public record WasteCategoryPoint(
        String category,
        double amountUsd,
        double sharePercentage) {
}
