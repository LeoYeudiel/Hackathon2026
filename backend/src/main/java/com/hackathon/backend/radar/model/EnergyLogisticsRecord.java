package com.hackathon.backend.radar.model;

public record EnergyLogisticsRecord(
        String logId,
        String date,
        String dayOfWeek,
        String shift,
        String plantId,
        double kwhConsumed,
        int deliveriesCompleted,
        int idleMinutes,
        String routeZone,
        double fuelLiters) {
}
