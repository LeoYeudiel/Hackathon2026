package com.hackathon.backend.finance.dto;

import java.util.List;

public record CloudFinanceSummaryResponse(
        BudgetConfigDto budgetConfig,
        List<CloudSpendItemDto> spendItems,
        List<ManualAllocationDto> allocations,
        List<MonthlyBudgetStatDto> monthlyStats) {
}
