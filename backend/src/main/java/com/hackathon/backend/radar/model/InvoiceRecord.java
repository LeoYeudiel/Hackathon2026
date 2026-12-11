package com.hackathon.backend.radar.model;

public record InvoiceRecord(
        String invoiceId,
        String date,
        String dayOfWeek,
        String shift,
        String plantId,
        String supplier,
        String category,
        double amountMxn,
        double unitCostMxn,
        int unitsBilled) {
}
