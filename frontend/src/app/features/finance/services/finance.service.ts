import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, switchMap, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthSessionStore } from '../../../core/services/auth-session.store';
import { I18nService } from '../../../core/services/i18n.service';
import { DataSourceType } from '../../radar/models/radar.model';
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

interface CloudFinanceSummaryDto {
  budgetConfig: ScheduledBudgetConfig;
  spendItems: CloudSpendItem[];
  allocations: ManualBudgetAllocation[];
  monthlyStats: MonthlyCloudBudgetStat[];
}

export const ALL_DATA_SOURCES: DataSourceType[] = [
  'CLOUD_BILLING_CUR',
  'EC2_COMPUTE',
  'RDS_DATABASES',
  'EBS_STORAGE',
  'S3_OBJECTS',
  'VPC_NAT_TRANSFER',
  'ELB_EIP_NETWORK',
  'LAMBDA_SERVERLESS',
  'CLOUDWATCH_LOGS',
  'BEDROCK_GENAI',
];

const DEFAULT_SCHEDULED_BUDGET: ScheduledBudgetConfig = {
  enabled: true,
  amountUsd: 165000,
  frequency: 'Mensual',
  nextResetDay: 1,
  costCenter: 'Plataforma Cloud AWS • FinOps',
  warningThresholdPct: 80,
  criticalThresholdPct: 100,
  onboardingCompleted: false,
  selectedSources: ALL_DATA_SOURCES,
};

@Injectable({ providedIn: 'root' })
export class FinanceService {
  private readonly http = inject(HttpClient);
  private readonly radarService = inject(RadarService);
  private readonly sessionStore = inject(AuthSessionStore);
  private readonly i18n = inject(I18nService);
  private readonly baseUrl = `${environment.apiUrl}/finance`;
  private lastSessionUserId: string | null = this.sessionStore.currentUser()?.id ?? null;

  private readonly baseMonthlyStatsSignal = signal<MonthlyCloudBudgetStat[]>([]);
  private readonly manualSpendItemsSignal = signal<CloudSpendItem[]>([]);
  private readonly scheduledBudgetSignal = signal<ScheduledBudgetConfig>(DEFAULT_SCHEDULED_BUDGET);
  private readonly manualAllocationsSignal = signal<ManualBudgetAllocation[]>([]);

  readonly scheduledBudget = this.scheduledBudgetSignal.asReadonly();
  readonly manualAllocations = this.manualAllocationsSignal.asReadonly();
  readonly isLoading = signal(false);
  readonly summaryLoaded = signal(false);

  constructor() {
    effect(() => {
      const activeUserId = this.sessionStore.currentUser()?.id ?? null;
      if (activeUserId !== this.lastSessionUserId) {
        this.lastSessionUserId = activeUserId;
        this.resetState();
      }
    });
  }

  resetState(): void {
    this.baseMonthlyStatsSignal.set([]);
    this.manualSpendItemsSignal.set([]);
    this.scheduledBudgetSignal.set(DEFAULT_SCHEDULED_BUDGET);
    this.manualAllocationsSignal.set([]);
    this.summaryLoaded.set(false);
    this.isLoading.set(false);
  }
  readonly onboardingCompleted = computed(() =>
    Boolean(this.scheduledBudgetSignal().onboardingCompleted),
  );
  readonly selectedSources = computed<DataSourceType[]>(() => {
    const sources = this.scheduledBudgetSignal().selectedSources;
    return sources && sources.length > 0 ? sources : ALL_DATA_SOURCES;
  });

  readonly isSyncedWithRadar = computed(() => this.radarService.analysis() !== null);

  readonly recoveredSavingsUsd = computed(() => this.radarService.resolvedSavingsUsd());

  readonly dailyBudgetEvolution = computed(() => {
    const analysis = this.radarService.analysis();
    const trend = analysis?.charts.dailySpendTrend ?? [];
    if (trend.length === 0) {
      return [];
    }

    const allocated = this.currentMonthBudgetAllocated();
    const totalRaw = trend.reduce((sum, pt) => sum + pt.actualCostUsd, 0);
    const resolved = this.radarService.resolvedSavingsUsd();
    const savingsFactor = totalRaw > 0 ? Math.max(0, (totalRaw - resolved) / totalRaw) : 1;

    let cumulativeSpend = 0;
    const totalDays = trend.length;
    const avgDaily = (totalRaw * savingsFactor) / totalDays;

    return trend.map((pt, idx) => {
      cumulativeSpend += pt.actualCostUsd * savingsFactor;
      return {
        date: pt.date,
        budgetUsd: Math.round(allocated),
        cumulativeSpendUsd: Math.round(cumulativeSpend),
        forecastUsd: Math.round(avgDaily * (idx + 1) * 1.04),
      };
    });
  });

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
    const persistedItems = this.manualSpendItemsSignal();

    if (!analysis) {
      return persistedItems;
    }

    const radarItems: CloudSpendItem[] = analysis.charts.serviceEfficiency
      .slice(0, 12)
      .map((pt, idx) => ({
        id: 100_000 + idx,
        name: `${pt.service} (${pt.environment.toUpperCase()})`,
        category: mapServiceToCategory(pt.service),
        environment: normalizeEnvironment(pt.environment),
        amountUsd: Math.round(pt.totalCostUsd),
        wasteUsd: Math.round(pt.wasteCostUsd),
        date: analysis.analyzedAt ? analysis.analyzedAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
        origin: 'Radar',
      }));

    return [...persistedItems, ...radarItems];
  });

  readonly currentBudget = computed(() => {
    const stats = this.monthlyStats();
    return stats.length > 0 ? stats[stats.length - 1].availableBudgetUsd : 0;
  });

  readonly currentMonthBudgetAllocated = computed(() => {
    const stats = this.monthlyStats();
    return stats.length > 0
      ? stats[stats.length - 1].budgetAllocatedUsd
      : this.scheduledBudgetSignal().amountUsd;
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
    const en = this.i18n.lang() === 'en';

    if (pct >= config.criticalThresholdPct) {
      return {
        level: 'critical',
        consumptionPct: pct,
        message: en
          ? `Spend at ${pct}% of monthly budget (exceeds ${config.criticalThresholdPct}% critical threshold). Remediate Radar findings to recover margin.`
          : `Consumo al ${pct}% del presupuesto mensual (supera umbral crítico de ${config.criticalThresholdPct}%). Remedia hallazgos en el Radar para recuperar margen.`,
      };
    }

    if (pct >= config.warningThresholdPct) {
      return {
        level: 'warning',
        consumptionPct: pct,
        message: en
          ? `Spend at ${pct}% of monthly budget (exceeds ${config.warningThresholdPct}% warning threshold).`
          : `Consumo al ${pct}% del presupuesto mensual (supera umbral de alerta de ${config.warningThresholdPct}%).`,
      };
    }

    return {
      level: 'ok',
      consumptionPct: pct,
      message: en
        ? `Healthy spend (${pct}% of monthly allocated budget).`
        : `Consumo saludable (${pct}% del presupuesto mensual asignado).`,
    };
  });

  ensureSummaryLoaded(): Observable<void> {
    if (this.summaryLoaded()) {
      return of(undefined);
    }
    return this.loadSummary();
  }

  loadSummary(): Observable<void> {
    this.isLoading.set(true);
    return this.http.get<CloudFinanceSummaryDto>(`${this.baseUrl}/summary`).pipe(
      tap((summary) => {
        this.applySummary(summary);
        this.summaryLoaded.set(true);
        this.isLoading.set(false);
      }),
      map(() => undefined),
      catchError(() => {
        this.isLoading.set(false);
        return of(undefined);
      }),
    );
  }

  addCloudSpend(
    name: string,
    category: CloudServiceCategory,
    environment: CloudEnvironment,
    amountUsd: number,
  ): Observable<CloudSpendItem> {
    return this.http
      .post<CloudSpendItem>(`${this.baseUrl}/spend-items`, {
        name: name.trim(),
        category,
        environment,
        amountUsd,
      })
      .pipe(
        switchMap((created) => this.loadSummary().pipe(map(() => created))),
      );
  }

  deleteCloudSpend(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/spend-items/${id}`).pipe(
      switchMap(() => this.loadSummary()),
    );
  }

  addManualAllocation(source: string, amountUsd: number): Observable<ManualBudgetAllocation> {
    return this.http
      .post<ManualBudgetAllocation>(`${this.baseUrl}/allocations`, {
        source: source.trim(),
        amountUsd,
      })
      .pipe(
        switchMap((created) => this.loadSummary().pipe(map(() => created))),
      );
  }

  saveScheduledBudget(config: ScheduledBudgetConfig): Observable<ScheduledBudgetConfig> {
    return this.http
      .put<ScheduledBudgetConfig>(`${this.baseUrl}/budget-config`, config)
      .pipe(
        switchMap((saved) => this.loadSummary().pipe(map(() => saved))),
      );
  }

  private applySummary(summary: CloudFinanceSummaryDto): void {
    const incoming = summary.budgetConfig ?? DEFAULT_SCHEDULED_BUDGET;
    this.scheduledBudgetSignal.set({
      ...DEFAULT_SCHEDULED_BUDGET,
      ...incoming,
      onboardingCompleted: Boolean(incoming.onboardingCompleted),
      selectedSources:
        incoming.selectedSources && incoming.selectedSources.length > 0
          ? incoming.selectedSources
          : ALL_DATA_SOURCES,
    });
    this.manualSpendItemsSignal.set(summary.spendItems ?? []);
    this.manualAllocationsSignal.set(summary.allocations ?? []);
    this.baseMonthlyStatsSignal.set(summary.monthlyStats ?? []);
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
