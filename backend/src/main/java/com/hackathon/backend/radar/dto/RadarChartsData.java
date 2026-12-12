package com.hackathon.backend.radar.dto;

import java.util.List;

public record RadarChartsData(
        List<DailySpendPoint> dailySpendTrend,
        List<ServiceEfficiencyPoint> serviceEfficiency,
        List<WasteCategoryPoint> wasteByCategory) {
}
