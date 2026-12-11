package com.hackathon.backend.radar.dto;

public record LeakageCategoryPoint(
        String category,
        double amountMxn,
        double sharePercentage) {
}
