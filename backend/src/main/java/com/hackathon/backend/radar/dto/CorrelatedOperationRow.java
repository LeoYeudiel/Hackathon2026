package com.hackathon.backend.radar.dto;

public record CorrelatedOperationRow(
        String date,
        String dayOfWeek,
        String shift,
        String plantId,
        String supplier,
        double invoiceAmountMxn,
        int consumedQty,
        int wasteQty,
        double kwhConsumed,
        int deliveriesCompleted,
        int idleMinutes,
        double costPerDeliveryMxn,
        double kwhPerDelivery,
        double anomalyScore,
        boolean anomalous,
        String anomalyReason) {
}
