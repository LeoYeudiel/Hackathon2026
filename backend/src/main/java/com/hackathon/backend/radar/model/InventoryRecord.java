package com.hackathon.backend.radar.model;

public record InventoryRecord(
        String recordId,
        String date,
        String dayOfWeek,
        String shift,
        String plantId,
        String sku,
        String itemName,
        int consumedQty,
        int wasteQty,
        int expectedQty,
        double unitCostMxn) {
}
