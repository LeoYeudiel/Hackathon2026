package com.hackathon.backend.finance.dto;

import com.hackathon.backend.finance.entity.CloudBudgetConfigEntity;
import com.hackathon.backend.radar.model.DataSourceType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Arrays;
import java.util.List;

public record BudgetConfigDto(
        boolean enabled,

        @Min(value = 1, message = "El presupuesto debe ser mayor a 0")
        double amountUsd,

        @NotBlank(message = "La frecuencia es obligatoria")
        @Size(max = 20)
        String frequency,

        @Min(1)
        @Max(28)
        int nextResetDay,

        @NotBlank(message = "El centro de costos es obligatorio")
        @Size(max = 150)
        String costCenter,

        @Min(50)
        @Max(99)
        int warningThresholdPct,

        @Min(70)
        @Max(150)
        int criticalThresholdPct,

        Boolean onboardingCompleted,

        List<String> selectedSources) {

    public static BudgetConfigDto from(CloudBudgetConfigEntity entity) {
        List<String> parsedSources;
        if (entity.getSelectedSources() == null || entity.getSelectedSources().isBlank()) {
            parsedSources = Arrays.stream(DataSourceType.values())
                    .map(Enum::name)
                    .toList();
        } else {
            parsedSources = Arrays.stream(entity.getSelectedSources().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isBlank())
                    .toList();
        }

        return new BudgetConfigDto(
                entity.isEnabled(),
                entity.getAmountUsd(),
                entity.getFrequency(),
                entity.getNextResetDay(),
                entity.getCostCenter(),
                entity.getWarningThresholdPct(),
                entity.getCriticalThresholdPct(),
                entity.isOnboardingCompleted(),
                parsedSources);
    }
}
