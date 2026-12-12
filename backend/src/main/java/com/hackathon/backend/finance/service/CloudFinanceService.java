package com.hackathon.backend.finance.service;

import com.hackathon.backend.exception.ResourceNotFoundException;
import com.hackathon.backend.finance.dto.BudgetConfigDto;
import com.hackathon.backend.finance.dto.CloudFinanceSummaryResponse;
import com.hackathon.backend.finance.dto.CloudSpendItemDto;
import com.hackathon.backend.finance.dto.CreateAllocationRequest;
import com.hackathon.backend.finance.dto.CreateCloudSpendRequest;
import com.hackathon.backend.finance.dto.ManualAllocationDto;
import com.hackathon.backend.finance.dto.MonthlyBudgetStatDto;
import com.hackathon.backend.finance.entity.CloudBudgetConfigEntity;
import com.hackathon.backend.finance.entity.CloudSpendItemEntity;
import com.hackathon.backend.finance.entity.ManualBudgetAllocationEntity;
import com.hackathon.backend.finance.repository.CloudBudgetConfigRepository;
import com.hackathon.backend.finance.repository.CloudSpendItemRepository;
import com.hackathon.backend.finance.repository.ManualBudgetAllocationRepository;
import com.hackathon.backend.radar.model.DataSourceType;
import com.hackathon.backend.service.UserActivityService;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CloudFinanceService {

    private final CloudBudgetConfigRepository budgetConfigRepository;
    private final CloudSpendItemRepository spendItemRepository;
    private final ManualBudgetAllocationRepository allocationRepository;
    private final UserActivityService activityService;

    public CloudFinanceService(
            CloudBudgetConfigRepository budgetConfigRepository,
            CloudSpendItemRepository spendItemRepository,
            ManualBudgetAllocationRepository allocationRepository,
            UserActivityService activityService) {
        this.budgetConfigRepository = budgetConfigRepository;
        this.spendItemRepository = spendItemRepository;
        this.allocationRepository = allocationRepository;
        this.activityService = activityService;
    }

    @Transactional
    public CloudFinanceSummaryResponse getSummary(String workspaceId) {
        CloudBudgetConfigEntity config = ensureBudgetConfig(workspaceId);
        ensureInitialSpendItems(workspaceId);
        ensureInitialAllocations(workspaceId);

        List<CloudSpendItemDto> items = spendItemRepository.findByWorkspaceIdOrderByIdDesc(workspaceId)
                .stream()
                .map(CloudSpendItemDto::from)
                .toList();

        List<ManualAllocationDto> allocations = allocationRepository
                .findByWorkspaceIdOrderByIdDesc(workspaceId)
                .stream()
                .map(ManualAllocationDto::from)
                .toList();

        List<MonthlyBudgetStatDto> monthlyStats = buildMonthlyStats(config, items, allocations);

        return new CloudFinanceSummaryResponse(
                BudgetConfigDto.from(config),
                items,
                allocations,
                monthlyStats);
    }

    @Transactional
    public BudgetConfigDto saveBudgetConfig(String workspaceId, BudgetConfigDto dto) {
        CloudBudgetConfigEntity entity = ensureBudgetConfig(workspaceId);
        entity.setEnabled(dto.enabled());
        entity.setAmountUsd(dto.amountUsd());
        entity.setFrequency(dto.frequency().trim());
        entity.setNextResetDay(dto.nextResetDay());
        entity.setCostCenter(dto.costCenter().trim());
        entity.setWarningThresholdPct(dto.warningThresholdPct());
        entity.setCriticalThresholdPct(Math.max(dto.warningThresholdPct() + 5, dto.criticalThresholdPct()));

        if (dto.onboardingCompleted() != null) {
            entity.setOnboardingCompleted(dto.onboardingCompleted());
        }

        List<String> validSources = normalizeSources(dto.selectedSources());
        if (!validSources.isEmpty()) {
            entity.setSelectedSources(String.join(",", validSources));
        }

        CloudBudgetConfigEntity saved = budgetConfigRepository.save(entity);
        String detail = Boolean.TRUE.equals(dto.onboardingCompleted())
                ? String.format(
                        "Configuración inicial: $%.0f USD • %d servicios AWS seleccionados",
                        saved.getAmountUsd(),
                        validSources.isEmpty() ? DataSourceType.values().length : validSources.size())
                : String.format(
                        "Tope %s en $%.0f USD (alertas %d%%/%d%%)",
                        saved.getFrequency(),
                        saved.getAmountUsd(),
                        saved.getWarningThresholdPct(),
                        saved.getCriticalThresholdPct());
        activityService.record(
                workspaceId,
                "Presupuesto Cloud actualizado",
                detail,
                "Presupuesto Cloud");
        return BudgetConfigDto.from(saved);
    }

    private List<String> normalizeSources(List<String> requested) {
        if (requested == null || requested.isEmpty()) {
            return List.of();
        }
        Set<String> valid = new LinkedHashSet<>();
        for (String item : requested) {
            if (item == null || item.isBlank()) {
                continue;
            }
            try {
                DataSourceType parsed = DataSourceType.valueOf(item.trim().toUpperCase());
                valid.add(parsed.name());
            } catch (IllegalArgumentException ignored) {
                // Ignora nombres desconocidos
            }
        }
        return List.copyOf(valid);
    }

    @Transactional
    public CloudSpendItemDto addSpendItem(String workspaceId, CreateCloudSpendRequest req) {
        ensureInitialSpendItems(workspaceId);
        String today = LocalDate.now().toString();
        double estimatedWaste = Math.round(req.amountUsd() * 0.2);

        CloudSpendItemEntity entity = new CloudSpendItemEntity(
                workspaceId,
                req.name().trim(),
                req.category().trim(),
                req.environment().trim().toLowerCase(),
                req.amountUsd(),
                estimatedWaste,
                today);

        CloudSpendItemEntity saved = spendItemRepository.save(entity);
        activityService.record(
                workspaceId,
                "Gasto Cloud registrado",
                String.format("%s (%s) por $%.0f USD", saved.getName(), saved.getCategory(), saved.getAmountUsd()),
                "Presupuesto Cloud");
        return CloudSpendItemDto.from(saved);
    }

    @Transactional
    public void deleteSpendItem(String workspaceId, Long id) {
        CloudSpendItemEntity entity = spendItemRepository.findByIdAndWorkspaceId(id, workspaceId)
                .orElseThrow(() -> new ResourceNotFoundException("Partida de gasto no encontrada con id: " + id));
        spendItemRepository.delete(entity);
        activityService.record(
                workspaceId,
                "Partida Cloud eliminada",
                "Se eliminó " + entity.getName() + " de Presupuesto Cloud",
                "Presupuesto Cloud");
    }

    @Transactional
    public ManualAllocationDto addAllocation(String workspaceId, CreateAllocationRequest req) {
        ensureInitialAllocations(workspaceId);
        String today = LocalDate.now().toString();

        ManualBudgetAllocationEntity entity = new ManualBudgetAllocationEntity(
                workspaceId,
                req.source().trim(),
                req.amountUsd(),
                today);

        ManualBudgetAllocationEntity saved = allocationRepository.save(entity);
        activityService.record(
                workspaceId,
                "Crédito / asignación agregada",
                String.format("%s (+$%.0f USD)", saved.getSource(), saved.getAmountUsd()),
                "Presupuesto Cloud");
        return ManualAllocationDto.from(saved);
    }

    private CloudBudgetConfigEntity ensureBudgetConfig(String workspaceId) {
        return budgetConfigRepository.findByWorkspaceId(workspaceId).orElseGet(() -> {
            CloudBudgetConfigEntity cfg = new CloudBudgetConfigEntity();
            cfg.setWorkspaceId(workspaceId);
            return budgetConfigRepository.save(cfg);
        });
    }

    private void ensureInitialSpendItems(String workspaceId) {
        if (spendItemRepository.existsByWorkspaceId(workspaceId)) {
            return;
        }
        List<CloudSpendItemEntity> seed = List.of(
                new CloudSpendItemEntity(workspaceId, "Clúster EC2 Compute (m6i.2xlarge Dev/Staging)", "EC2 Compute", "staging", 34800, 14200, "2026-12-01"),
                new CloudSpendItemEntity(workspaceId, "Amazon RDS PostgreSQL Multi-AZ", "RDS Databases", "prod", 28400, 6100, "2026-12-02"),
                new CloudSpendItemEntity(workspaceId, "Amazon Bedrock Claude / Tokens Inferencia", "Amazon Bedrock", "prod", 21500, 5900, "2026-12-03"),
                new CloudSpendItemEntity(workspaceId, "NAT Gateway Cross-AZ Data Processing", "NAT & Network", "prod", 14900, 4800, "2026-12-04"),
                new CloudSpendItemEntity(workspaceId, "Volúmenes EBS gp3 / gp2 Unattached", "EBS Storage", "dev", 9600, 3400, "2026-12-05"),
                new CloudSpendItemEntity(workspaceId, "Buckets Amazon S3 Data Lake Standard", "S3 Storage", "shared", 11200, 2100, "2026-12-05"),
                new CloudSpendItemEntity(workspaceId, "Application Load Balancers & Elastic IPs", "ELB & EIP", "staging", 6400, 1350, "2026-12-06"),
                new CloudSpendItemEntity(workspaceId, "AWS Lambda ETL & Workers Serverless", "AWS Lambda", "prod", 7800, 950, "2026-12-07"),
                new CloudSpendItemEntity(workspaceId, "CloudWatch Logs Ingesta Debug", "CloudWatch Logs", "dev", 6900, 2700, "2026-12-08"),
                new CloudSpendItemEntity(workspaceId, "AWS Enterprise Support & Tax", "Soporte & Otros", "shared", 6700, 0, "2026-12-09"));
        spendItemRepository.saveAll(seed);
    }

    private void ensureInitialAllocations(String workspaceId) {
        if (allocationRepository.existsByWorkspaceId(workspaceId)) {
            return;
        }
        List<ManualBudgetAllocationEntity> seed = List.of(
                new ManualBudgetAllocationEntity(workspaceId, "Créditos AWS Activate / POC FinOps", 15000, "2026-12-04"),
                new ManualBudgetAllocationEntity(workspaceId, "Ampliación presupuesto Q4 GenAI Bedrock", 10000, "2026-12-01"),
                new ManualBudgetAllocationEntity(workspaceId, "Reasignación ahorro Savings Plans EC2", 6500, "2026-11-26"));
        allocationRepository.saveAll(seed);
    }

    private List<MonthlyBudgetStatDto> buildMonthlyStats(
            CloudBudgetConfigEntity config,
            List<CloudSpendItemDto> items,
            List<ManualAllocationDto> allocations) {

        double currentMonthSpend = items.stream().mapToDouble(CloudSpendItemDto::amountUsd).sum();
        double currentMonthWaste = items.stream().mapToDouble(CloudSpendItemDto::wasteUsd).sum();
        double extraAllocations = Math.max(
                0.0,
                allocations.stream().mapToDouble(ManualAllocationDto::amountUsd).sum() - 31_500.0);
        double currentBudget = config.getAmountUsd() + extraAllocations;

        List<MonthlyBudgetStatDto> stats = new ArrayList<>(12);
        stats.add(new MonthlyBudgetStatDto("Ene", 145000, 112400, 116000, 18500, 32600));
        stats.add(new MonthlyBudgetStatDto("Feb", 145000, 118900, 121000, 21200, 26100));
        stats.add(new MonthlyBudgetStatDto("Mar", 150000, 126400, 129000, 24800, 23600));
        stats.add(new MonthlyBudgetStatDto("Abr", 150000, 123500, 126500, 22100, 26500));
        stats.add(new MonthlyBudgetStatDto("May", 155000, 134200, 138000, 27900, 20800));
        stats.add(new MonthlyBudgetStatDto("Jun", 155000, 139800, 144000, 31400, 15200));
        stats.add(new MonthlyBudgetStatDto("Jul", 160000, 146500, 151000, 34200, 13500));
        stats.add(new MonthlyBudgetStatDto("Ago", 160000, 141300, 145000, 29600, 18700));
        stats.add(new MonthlyBudgetStatDto("Sep", 160000, 149800, 155000, 36500, 10200));
        stats.add(new MonthlyBudgetStatDto("Oct", 165000, 154200, 161000, 38900, 10800));
        stats.add(new MonthlyBudgetStatDto("Nov", 165000, 158400, 166000, 42100, 6600));
        stats.add(new MonthlyBudgetStatDto(
                "Dic",
                Math.round(currentBudget),
                Math.round(currentMonthSpend),
                Math.round(currentMonthSpend * 1.07),
                Math.round(currentMonthWaste),
                Math.round(currentBudget - currentMonthSpend)));
        return stats;
    }
}
