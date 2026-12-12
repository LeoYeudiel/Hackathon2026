import { computed, inject, Injectable, signal } from '@angular/core';
import { RadarService } from '../../radar/services/radar.service';
import {
  BudgetAlertStatus,
  CloudEnvironment,
  CloudServiceCategory,
  CloudSpendItem,
  ManualBudgetAllocation,
  MonthlyCloudBudgetStat,
  ScheduledBudgetConfig,
} from '../models/finance.model';

const BUDGET_CONFIG_STORAGE_KEY = 'cloud_budget_config';

const DEFAULT_SCHEDULED_BUDGET: ScheduledBudgetConfig = {
  enabled: true,
  amountUsd: 165000,
  frequency: 'Mensual',
  nextResetDay: 1,
  costCenter: 'Plataforma Cloud AWS • FinOps',
  warningThresholdPct: 80,
  criticalThresholdPct: 100,
};

const INITIAL_MONTHLY_STATS: MonthlyCloudBudgetStat[] = [
  {
    month: 'Ene',
    budgetAllocatedUsd: 145000,
    cloudSpendUsd: 112400,
    forecastSpendUsd: 116000,
    detectedWasteUsd: 18500,
    availableBudgetUsd: 32600,
  },
  {
    month: 'Feb',
    budgetAllocatedUsd: 145000,
    cloudSpendUsd: 118900,
    forecastSpendUsd: 121000,
    detectedWasteUsd: 21200,
    availableBudgetUsd: 26100,
  },
  {
    month: 'Mar',
    budgetAllocatedUsd: 150000,
    cloudSpendUsd: 126400,
    forecastSpendUsd: 129000,
    detectedWasteUsd: 24800,
    availableBudgetUsd: 23600,
  },
  {
    month: 'Abr',
    budgetAllocatedUsd: 150000,
    cloudSpendUsd: 123500,
    forecastSpendUsd: 126500,
    detectedWasteUsd: 22100,
    availableBudgetUsd: 26500,
  },
  {
    month: 'May',
    budgetAllocatedUsd: 155000,
    cloudSpendUsd: 134200,
    forecastSpendUsd: 138000,
    detectedWasteUsd: 27900,
    availableBudgetUsd: 20800,
  },
  {
    month: 'Jun',
    budgetAllocatedUsd: 155000,
    cloudSpendUsd: 139800,
    forecastSpendUsd: 144000,
    detectedWasteUsd: 31400,
    availableBudgetUsd: 15200,
  },
  {
    month: 'Jul',
    budgetAllocatedUsd: 160000,
    cloudSpendUsd: 146500,
    forecastSpendUsd: 151000,
    detectedWasteUsd: 34200,
    availableBudgetUsd: 13500,
  },
  {
    month: 'Ago',
    budgetAllocatedUsd: 160000,
    cloudSpendUsd: 141300,
    forecastSpendUsd: 145000,
    detectedWasteUsd: 29600,
    availableBudgetUsd: 18700,
  },
  {
    month: 'Sep',
    budgetAllocatedUsd: 160000,
    cloudSpendUsd: 149800,
    forecastSpendUsd: 155000,
    detectedWasteUsd: 36500,
    availableBudgetUsd: 10200,
  },
  {
    month: 'Oct',
    budgetAllocatedUsd: 165000,
    cloudSpendUsd: 154200,
    forecastSpendUsd: 161000,
    detectedWasteUsd: 38900,
    availableBudgetUsd: 10800,
  },
  {
    month: 'Nov',
    budgetAllocatedUsd: 165000,
    cloudSpendUsd: 158400,
    forecastSpendUsd: 166000,
    detectedWasteUsd: 42100,
    availableBudgetUsd: 6600,
  },
  {
    month: 'Dic',
    budgetAllocatedUsd: 165000,
    cloudSpendUsd: 148200,
    forecastSpendUsd: 159500,
    detectedWasteUsd: 39400,
    availableBudgetUsd: 16800,
  },
];

const INITIAL_CLOUD_SPEND_ITEMS: CloudSpendItem[] = [
  {
    id: 1,
    name: 'Clúster EC2 Compute (m6i.2xlarge Dev/Staging)',
    category: 'EC2 Compute',
    environment: 'staging',
    amountUsd: 34800,
    wasteUsd: 14200,
    date: '2026-12-01',
    origin: 'Manual',
  },
  {
    id: 2,
    name: 'Amazon RDS PostgreSQL Multi-AZ',
    category: 'RDS Databases',
    environment: 'prod',
    amountUsd: 28400,
    wasteUsd: 6100,
    date: '2026-12-02',
    origin: 'Manual',
  },
  {
    id: 3,
    name: 'Amazon Bedrock Claude / Tokens Inferencia',
    category: 'Amazon Bedrock',
    environment: 'prod',
    amountUsd: 21500,
    wasteUsd: 5900,
    date: '2026-12-03',
    origin: 'Manual',
  },
  {
    id: 4,
    name: 'NAT Gateway Cross-AZ Data Processing',
    category: 'NAT & Network',
    environment: 'prod',
    amountUsd: 14900,
    wasteUsd: 4800,
    date: '2026-12-04',
    origin: 'Manual',
  },
  {
    id: 5,
    name: 'Volúmenes EBS gp3 / gp2 Unattached',
    category: 'EBS Storage',
    environment: 'dev',
    amountUsd: 9600,
    wasteUsd: 3400,
    date: '2026-12-05',
    origin: 'Manual',
  },
  {
    id: 6,
    name: 'Buckets Amazon S3 Data Lake Standard',
    category: 'S3 Storage',
    environment: 'shared',
    amountUsd: 11200,
    wasteUsd: 2100,
    date: '2026-12-05',
    origin: 'Manual',
  },
  {
    id: 7,
    name: 'Application Load Balancers & Elastic IPs',
    category: 'ELB & EIP',
    environment: 'staging',
    amountUsd: 6400,
    wasteUsd: 1350,
    date: '2026-12-06',
    origin: 'Manual',
  },
  {
    id: 8,
    name: 'AWS Lambda ETL & Workers Serverless',
    category: 'AWS Lambda',
    environment: 'prod',
    amountUsd: 7800,
    wasteUsd: 950,
    date: '2026-12-07',
    origin: 'Manual',
  },
  {
    id: 9,
    name: 'CloudWatch Logs Ingesta Debug',
    category: 'CloudWatch Logs',
    environment: 'dev',
    amountUsd: 6900,
    wasteUsd: 2700,
    date: '2026-12-08',
    origin: 'Manual',
  },
  {
    id: 10,
    name: 'AWS Enterprise Support & Tax',
    category: 'Soporte & Otros',
    environment: 'shared',
    amountUsd: 6700,
    wasteUsd: 0,
    date: '2026-12-09',
    origin: 'Manual',
  },
];

const INITIAL_MANUAL_ALLOCATIONS: ManualBudgetAllocation[] = [
  { id: 1, source: 'Créditos AWS Activate / POC FinOps', amountUsd: 15000, date: '2026-12-04' },
  { id: 2, source: 'Ampliación presupuesto Q4 GenAI Bedrock', amountUsd: 10000, date: '2026-12-01' },
  { id: 3, source: 'Reasignación ahorro Savings Plans EC2', amountUsd: 6500, date: '2026-11-26' },
];

@Injectable({ providedIn: 'root' })
export class FinanceService {
  private readonly radarService = inject(RadarService);

  private readonly baseMonthlyStatsSignal =
    signal<MonthlyCloudBudgetStat[]>(INITIAL_MONTHLY_STATS);
  private readonly manualSpendItemsSignal =
    signal<CloudSpendItem[]>(INITIAL_CLOUD_SPEND_ITEMS);
  private readonly scheduledBudgetSignal = signal<ScheduledBudgetConfig>(
    this.loadStoredBudgetConfig(),
  );
  private readonly manualAllocationsSignal = signal<ManualBudgetAllocation[]>(
    INITIAL_MANUAL_ALLOCATIONS,
  );

  readonly scheduledBudget = this.scheduledBudgetSignal.asReadonly();
  readonly manualAllocations = this.manualAllocationsSignal.asReadonly();

  readonly isSyncedWithRadar = computed(() => this.radarService.analysis() !== null);

  readonly recoveredSavingsUsd = computed(() => this.radarService.resolvedSavingsUsd());

  readonly monthlyStats = computed<MonthlyCloudBudgetStat[]>(() => {
    const base = this.baseMonthlyStatsSignal();
    const analysis = this.radarService.analysis();
    const resolvedSavings = this.radarService.resolvedSavingsUsd();

    if (!analysis || base.length === 0) {
      return base;
    }

    const lastIdx = base.length - 1;
    const latestBase = base[lastIdx];
    const effectiveSpend = Math.max(
      0,
      Math.round(analysis.kpis.totalCloudSpendUsd - resolvedSavings),
    );
    const remainingWaste = Math.max(
      0,
      Math.round(analysis.kpis.estimatedWasteUsd - resolvedSavings),
    );
    const allocated = Math.max(
      latestBase.budgetAllocatedUsd,
      this.scheduledBudgetSignal().amountUsd,
    );

    return base.map((item, idx) =>
      idx === lastIdx
        ? {
            ...item,
            budgetAllocatedUsd: allocated,
            cloudSpendUsd: effectiveSpend,
            forecastSpendUsd: Math.round(effectiveSpend * 1.07),
            detectedWasteUsd: remainingWaste,
            availableBudgetUsd: allocated - effectiveSpend,
          }
        : item,
    );
  });

  readonly cloudSpendItems = computed<CloudSpendItem[]>(() => {
    const analysis = this.radarService.analysis();
    const manualItems = this.manualSpendItemsSignal();

    if (!analysis) {
      return manualItems;
    }

    const radarItems: CloudSpendItem[] = analysis.charts.serviceEfficiency
      .slice(0, 12)
      .map((pt, idx) => ({
        id: 10_000 + idx,
        name: `${pt.service} (${pt.environment.toUpperCase()})`,
        category: mapServiceToCategory(pt.service),
        environment: normalizeEnvironment(pt.environment),
        amountUsd: Math.round(pt.totalCostUsd),
        wasteUsd: Math.round(pt.wasteCostUsd),
        date: analysis.analyzedAt ? analysis.analyzedAt.slice(0, 10) : '2026-12-12',
        origin: 'Radar',
      }));

    const userAddedManual = manualItems.filter((item) => item.id > 10);
    return [...userAddedManual, ...radarItems];
  });

  readonly currentBudget = computed(() => {
    const stats = this.monthlyStats();
    return stats.length > 0 ? stats[stats.length - 1].availableBudgetUsd : 0;
  });

  readonly currentMonthBudgetAllocated = computed(() => {
    const stats = this.monthlyStats();
    return stats.length > 0 ? stats[stats.length - 1].budgetAllocatedUsd : 0;
  });

  readonly currentMonthSpend = computed(() => {
    const stats = this.monthlyStats();
    return stats.length > 0 ? stats[stats.length - 1].cloudSpendUsd : 0;
  });

  readonly currentMonthWaste = computed(() => {
    const stats = this.monthlyStats();
    return stats.length > 0 ? stats[stats.length - 1].detectedWasteUsd : 0;
  });

  readonly totalListedSpendUsd = computed(() =>
    this.cloudSpendItems().reduce((sum, item) => sum + item.amountUsd, 0),
  );

  readonly budgetConsumptionPct = computed(() => {
    const allocated = this.currentMonthBudgetAllocated();
    if (allocated <= 0) {
      return 0;
    }
    return Math.round((this.currentMonthSpend() / allocated) * 100);
  });

  readonly budgetAlert = computed<BudgetAlertStatus>(() => {
    const pct = this.budgetConsumptionPct();
    const config = this.scheduledBudgetSignal();

    if (pct >= config.criticalThresholdPct) {
      return {
        level: 'critical',
        consumptionPct: pct,
        message: `Consumo al ${pct}% del presupuesto mensual (supera umbral crítico de ${config.criticalThresholdPct}%). Remedia hallazgos en el Radar para recuperar margen.`,
      };
    }

    if (pct >= config.warningThresholdPct) {
      return {
        level: 'warning',
        consumptionPct: pct,
        message: `Consumo al ${pct}% del presupuesto mensual (supera umbral de alerta de ${config.warningThresholdPct}%).`,
      };
    }

    return {
      level: 'ok',
      consumptionPct: pct,
      message: `Consumo saludable (${pct}% del presupuesto mensual asignado).`,
    };
  });

  addCloudSpend(
    name: string,
    category: CloudServiceCategory,
    environment: CloudEnvironment,
    amountUsd: number,
  ): CloudSpendItem {
    const current = this.manualSpendItemsSignal();
    const nextId = current.length > 0 ? Math.max(...current.map((e) => e.id)) + 1 : 1;
    const item: CloudSpendItem = {
      id: nextId,
      name: name.trim(),
      category,
      environment,
      amountUsd,
      wasteUsd: Math.round(amountUsd * 0.2),
      date: new Date().toISOString().slice(0, 10),
      origin: 'Manual',
    };

    this.manualSpendItemsSignal.update((list) => [item, ...list]);
    this.adjustLatestMonth(0, amountUsd);
    return item;
  }

  deleteCloudSpend(id: number): void {
    const target = this.manualSpendItemsSignal().find((e) => e.id === id);
    if (!target) {
      return;
    }
    this.manualSpendItemsSignal.update((list) => list.filter((e) => e.id !== id));
    this.adjustLatestMonth(0, -target.amountUsd);
  }

  addManualAllocation(source: string, amountUsd: number): ManualBudgetAllocation {
    const current = this.manualAllocationsSignal();
    const nextId = current.length > 0 ? Math.max(...current.map((i) => i.id)) + 1 : 1;
    const entry: ManualBudgetAllocation = {
      id: nextId,
      source: source.trim(),
      amountUsd,
      date: new Date().toISOString().slice(0, 10),
    };

    this.manualAllocationsSignal.update((list) => [entry, ...list]);
    this.adjustLatestMonth(amountUsd, 0);
    return entry;
  }

  saveScheduledBudget(config: ScheduledBudgetConfig): void {
    const normalized: ScheduledBudgetConfig = { ...config };
    this.scheduledBudgetSignal.set(normalized);
    this.saveBudgetConfig(normalized);

    this.baseMonthlyStatsSignal.update((stats) => {
      if (stats.length === 0) {
        return stats;
      }
      const lastIndex = stats.length - 1;
      return stats.map((item, idx) =>
        idx === lastIndex
          ? {
              ...item,
              budgetAllocatedUsd: normalized.amountUsd,
              availableBudgetUsd: normalized.amountUsd - item.cloudSpendUsd,
            }
          : item,
      );
    });
  }

  private adjustLatestMonth(budgetDelta: number, spendDelta: number): void {
    this.baseMonthlyStatsSignal.update((stats) => {
      if (stats.length === 0) {
        return stats;
      }
      const lastIndex = stats.length - 1;
      return stats.map((item, idx) => {
        if (idx !== lastIndex) {
          return item;
        }
        const nextBudget = Math.max(0, item.budgetAllocatedUsd + budgetDelta);
        const nextSpend = Math.max(0, item.cloudSpendUsd + spendDelta);
        return {
          ...item,
          budgetAllocatedUsd: nextBudget,
          cloudSpendUsd: nextSpend,
          forecastSpendUsd: Math.round(nextSpend * 1.07),
          availableBudgetUsd: nextBudget - nextSpend,
        };
      });
    });
  }

  private loadStoredBudgetConfig(): ScheduledBudgetConfig {
    try {
      const raw = window.localStorage?.getItem(BUDGET_CONFIG_STORAGE_KEY);
      if (!raw) {
        return DEFAULT_SCHEDULED_BUDGET;
      }
      return { ...DEFAULT_SCHEDULED_BUDGET, ...(JSON.parse(raw) as Partial<ScheduledBudgetConfig>) };
    } catch {
      return DEFAULT_SCHEDULED_BUDGET;
    }
  }

  private saveBudgetConfig(config: ScheduledBudgetConfig): void {
    try {
      window.localStorage?.setItem(BUDGET_CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignora errores de almacenamiento restringido
    }
  }
}

function mapServiceToCategory(serviceName: string): CloudServiceCategory {
  const s = serviceName.toUpperCase();
  if (s.includes('EC2')) return 'EC2 Compute';
  if (s.includes('RDS')) return 'RDS Databases';
  if (s.includes('EBS')) return 'EBS Storage';
  if (s.includes('S3')) return 'S3 Storage';
  if (s.includes('NAT') || s.includes('VPC')) return 'NAT & Network';
  if (s.includes('ELB') || s.includes('EIP')) return 'ELB & EIP';
  if (s.includes('LAMBDA')) return 'AWS Lambda';
  if (s.includes('CLOUDWATCH') || s.includes('LOG')) return 'CloudWatch Logs';
  if (s.includes('BEDROCK')) return 'Amazon Bedrock';
  return 'Soporte & Otros';
}

function normalizeEnvironment(env: string): CloudEnvironment {
  const lower = env.toLowerCase();
  if (lower === 'prod' || lower === 'production') return 'prod';
  if (lower === 'staging' || lower === 'stage') return 'staging';
  if (lower === 'dev' || lower === 'development') return 'dev';
  return 'shared';
}
