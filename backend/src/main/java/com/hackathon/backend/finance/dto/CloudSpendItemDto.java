package com.hackathon.backend.finance.dto;

import com.hackathon.backend.finance.entity.CloudSpendItemEntity;

public record CloudSpendItemDto(
        Long id,
        String name,
        String category,
        String environment,
        double amountUsd,
        double wasteUsd,
        String date,
        String origin) {

    public static CloudSpendItemDto from(CloudSpendItemEntity entity) {
        return new CloudSpendItemDto(
                entity.getId(),
                entity.getName(),
                entity.getCategory(),
                entity.getEnvironment(),
                entity.getAmountUsd(),
                entity.getWasteUsd(),
                entity.getSpendDate(),
                "Manual");
    }
}
