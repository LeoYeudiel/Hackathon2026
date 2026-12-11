package com.hackathon.backend.radar.dto;

public record PlantShiftEfficiencyPoint(
        String label,
        String plantId,
        String shift,
        double avgKwhPerDelivery,
        double avgIdleMinutes,
        double avgCostPerDeliveryMxn,
        boolean anomalous) {
}
