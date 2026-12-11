package com.hackathon.backend.radar.dto;

import java.util.List;

public record RadarChartsData(
        List<ShiftDayChartPoint> shiftDayComparison,
        List<PlantShiftEfficiencyPoint> plantEfficiency,
        List<LeakageCategoryPoint> leakageByCategory) {
}
