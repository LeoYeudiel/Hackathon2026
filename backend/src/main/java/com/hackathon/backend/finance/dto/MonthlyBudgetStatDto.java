package com.hackathon.backend.finance.dto;

public record MonthlyBudgetStatDto(
        String month,
        double budgetAllocatedUsd,
        double cloudSpendUsd,
        double forecastSpendUsd,
        double detectedWasteUsd,
        double availableBudgetUsd) {
}
