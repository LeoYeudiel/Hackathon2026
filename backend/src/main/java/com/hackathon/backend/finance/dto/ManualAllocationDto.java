package com.hackathon.backend.finance.dto;

import com.hackathon.backend.finance.entity.ManualBudgetAllocationEntity;

public record ManualAllocationDto(
        Long id,
        String source,
        double amountUsd,
        String date) {

    public static ManualAllocationDto from(ManualBudgetAllocationEntity entity) {
        return new ManualAllocationDto(
                entity.getId(),
                entity.getSource(),
                entity.getAmountUsd(),
                entity.getAllocationDate());
    }
}
