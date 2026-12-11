package com.hackathon.backend.radar.dto;

public record ShiftDayChartPoint(
        String label,
        String dayOfWeek,
        String shift,
        double avgInvoiceSpendMxn,
        double avgDeliveries,
        double avgWasteUnits,
        boolean anomalous) {
}
