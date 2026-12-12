import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { AccentChartPalette, ThemeService } from '../../core/services/theme.service';
import {
  BudgetAllocationFrequency,
  CloudEnvironment,
  CloudServiceCategory,
} from './models/finance.model';
import { FinanceService } from './services/finance.service';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

@Component({
  selector: 'app-finance-dashboard',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './finance-dashboard.component.html',
})
export class FinanceDashboardComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  readonly financeService = inject(FinanceService);
  private readonly themeService = inject(ThemeService);

  private readonly budgetCanvas =
    viewChild<ElementRef<HTMLCanvasElement>>('budgetChartCanvas');
  private readonly comparisonCanvas =
    viewChild<ElementRef<HTMLCanvasElement>>('comparisonChartCanvas');

  private budgetChart: Chart<'line'> | null = null;
  private comparisonChart: Chart<'bar'> | null = null;

  readonly selectedRange = signal<6 | 12>(12);
  readonly selectedCategory = signal<'Todas' | CloudServiceCategory>('Todas');
  readonly showSpendForm = signal(false);
  readonly budgetMode = signal<'manual' | 'scheduled'>('manual');
  readonly budgetFeedback = signal<string | null>(null);

  readonly categories: CloudServiceCategory[] = [
    'EC2 Compute',
    'RDS Databases',
    'EBS Storage',
    'S3 Storage',
    'NAT & Network',
    'ELB & EIP',
    'AWS Lambda',
    'CloudWatch Logs',
    'Amazon Bedrock',
    'Soporte & Otros',
  ];

  readonly environments: CloudEnvironment[] = ['prod', 'staging', 'dev', 'shared'];
  readonly frequencies: BudgetAllocationFrequency[] = ['Mensual', 'Trimestral', 'Anual'];

  readonly visibleStats = computed(() => {
    const all = this.financeService.monthlyStats();
    const range = this.selectedRange();
    return all.slice(-range);
  });

  readonly filteredSpendItems = computed(() => {
    const category = this.selectedCategory();
    const list = this.financeService.cloudSpendItems();
    return category === 'Todas'
      ? list
      : list.filter((item) => item.category === category);
  });

  readonly spendForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    category: ['EC2 Compute' as CloudServiceCategory, [Validators.required]],
    environment: ['dev' as CloudEnvironment, [Validators.required]],
    amountUsd: [0, [Validators.required, Validators.min(1)]],
  });

  readonly manualAllocationForm = this.fb.nonNullable.group({
    source: ['', [Validators.required, Validators.minLength(2)]],
    amountUsd: [0, [Validators.required, Validators.min(1)]],
  });

  readonly scheduledBudgetForm = this.fb.nonNullable.group({
    enabled: [this.financeService.scheduledBudget().enabled],
    costCenter: [
      this.financeService.scheduledBudget().costCenter,
      [Validators.required, Validators.minLength(2)],
    ],
    amountUsd: [
      this.financeService.scheduledBudget().amountUsd,
      [Validators.required, Validators.min(1)],
    ],
    frequency: [this.financeService.scheduledBudget().frequency],
    nextResetDay: [
      this.financeService.scheduledBudget().nextResetDay,
      [Validators.required, Validators.min(1), Validators.max(28)],
    ],
    warningThresholdPct: [
      this.financeService.scheduledBudget().warningThresholdPct,
      [Validators.required, Validators.min(50), Validators.max(99)],
    ],
    criticalThresholdPct: [
      this.financeService.scheduledBudget().criticalThresholdPct,
      [Validators.required, Validators.min(70), Validators.max(150)],
    ],
  });

  constructor() {
    effect(() => {
      const budgetEl = this.budgetCanvas()?.nativeElement;
      const comparisonEl = this.comparisonCanvas()?.nativeElement;
      const stats = this.visibleStats();
      const allStats = this.financeService.monthlyStats();
      const dark = this.themeService.isDark();
      const palette = this.themeService.accentPalette();

      if (budgetEl) {
        this.renderBudgetLineChart(budgetEl, stats, dark, palette);
      }
      if (comparisonEl) {
        this.renderComparisonBarChart(comparisonEl, allStats, dark, palette);
      }
    });
    effect(() => {
      const cfg = this.financeService.scheduledBudget();
      this.scheduledBudgetForm.patchValue(
        {
          enabled: cfg.enabled,
          costCenter: cfg.costCenter,
          amountUsd: cfg.amountUsd,
          frequency: cfg.frequency,
          nextResetDay: cfg.nextResetDay,
          warningThresholdPct: cfg.warningThresholdPct,
          criticalThresholdPct: cfg.criticalThresholdPct,
        },
        { emitEvent: false },
      );
    });
  }

  ngOnInit(): void {
    this.financeService.loadSummary().subscribe();
  }

  ngOnDestroy(): void {
    this.budgetChart?.destroy();
    this.comparisonChart?.destroy();
  }

  setRange(range: 6 | 12): void {
    this.selectedRange.set(range);
  }

  onCategoryFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as 'Todas' | CloudServiceCategory;
    this.selectedCategory.set(value);
  }

  toggleSpendForm(): void {
    this.showSpendForm.update((open) => !open);
  }

  submitSpend(): void {
    if (this.spendForm.invalid) {
      this.spendForm.markAllAsTouched();
      return;
    }
    const { name, category, environment, amountUsd } = this.spendForm.getRawValue();
    this.financeService
      .addCloudSpend(name, category, environment, Number(amountUsd))
      .subscribe({
        next: () => {
          this.spendForm.reset({
            name: '',
            category: 'EC2 Compute',
            environment: 'dev',
            amountUsd: 0,
          });
          this.showSpendForm.set(false);
        },
      });
  }

  removeSpend(id: number): void {
    this.financeService.deleteCloudSpend(id).subscribe();
  }

  submitManualAllocation(): void {
    this.budgetFeedback.set(null);
    if (this.manualAllocationForm.invalid) {
      this.manualAllocationForm.markAllAsTouched();
      return;
    }
    const { source, amountUsd } = this.manualAllocationForm.getRawValue();
    this.financeService.addManualAllocation(source, Number(amountUsd)).subscribe({
      next: () => {
        this.manualAllocationForm.reset({ source: '', amountUsd: 0 });
        this.budgetFeedback.set(
          `Se sumaron ${this.formatUsd(Number(amountUsd))} de "${source.trim()}" al presupuesto Cloud en BD.`,
        );
      },
    });
  }

  submitScheduledBudget(): void {
    this.budgetFeedback.set(null);
    if (this.scheduledBudgetForm.invalid) {
      this.scheduledBudgetForm.markAllAsTouched();
      return;
    }
    const raw = this.scheduledBudgetForm.getRawValue();
    const warning = Number(raw.warningThresholdPct);
    const critical = Math.max(warning + 5, Number(raw.criticalThresholdPct));

    this.financeService
      .saveScheduledBudget({
        enabled: raw.enabled,
        costCenter: raw.costCenter.trim(),
        amountUsd: Number(raw.amountUsd),
        frequency: raw.frequency,
        nextResetDay: Number(raw.nextResetDay),
        warningThresholdPct: warning,
        criticalThresholdPct: critical,
        onboardingCompleted: true,
        selectedSources: this.financeService.selectedSources(),
      })
      .subscribe({
        next: () => {
          this.budgetFeedback.set(
            raw.enabled
              ? `Presupuesto Cloud (${raw.frequency}) guardado en BD en ${this.formatUsd(Number(raw.amountUsd))} con alertas al ${warning}% / ${critical}%.`
              : 'Asignación automática de presupuesto pausada en BD.',
          );
        },
      });
  }

  formatUsd(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value);
  }

  categoryBadgeClass(category: CloudServiceCategory): string {
    switch (category) {
      case 'Amazon Bedrock':
        return 'bg-indigo-500/15 text-indigo-900 border border-indigo-500/25 dark:bg-indigo-400/15 dark:text-indigo-200 dark:border-indigo-400/25';
      case 'EC2 Compute':
      case 'RDS Databases':
        return 'bg-emerald-500/15 text-emerald-900 border border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-200 dark:border-emerald-400/25';
      case 'NAT & Network':
      case 'ELB & EIP':
        return 'bg-amber-500/15 text-amber-900 border border-amber-500/25 dark:bg-amber-400/15 dark:text-amber-200 dark:border-amber-400/25';
      case 'CloudWatch Logs':
      case 'EBS Storage':
        return 'bg-rose-500/15 text-rose-800 border border-rose-500/25 dark:bg-rose-400/15 dark:text-rose-200 dark:border-rose-400/25';
      default:
        return 'bg-teal-500/15 text-teal-900 border border-teal-500/25 dark:bg-teal-400/15 dark:text-teal-200 dark:border-teal-400/25';
    }
  }

  private renderBudgetLineChart(
    canvas: HTMLCanvasElement,
    stats: ReturnType<typeof this.visibleStats>,
    dark: boolean,
    palette: AccentChartPalette,
  ): void {
    this.budgetChart?.destroy();

    const textColor = dark ? '#d1e8de' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';

    this.budgetChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: stats.map((s) => s.month),
        datasets: [
          {
            label: 'Presupuesto asignado (USD)',
            data: stats.map((s) => s.budgetAllocatedUsd),
            borderColor: palette.primaryHex,
            backgroundColor: dark ? palette.fillDark : palette.fillLight,
            pointBackgroundColor: palette.primaryDarkHex,
            pointBorderColor: dark ? '#0b1f18' : '#ffffff',
            pointBorderWidth: 2,
            pointRadius: 3.5,
            borderWidth: 2.5,
            fill: true,
            tension: 0.3,
          },
          {
            label: 'Gasto Cloud real (USD)',
            data: stats.map((s) => s.cloudSpendUsd),
            borderColor: '#f43f5e',
            backgroundColor: 'transparent',
            pointBackgroundColor: '#e11d48',
            pointRadius: 3.5,
            borderWidth: 2.5,
            tension: 0.3,
          },
          {
            label: 'Proyección Forecast (USD)',
            data: stats.map((s) => s.forecastSpendUsd),
            borderColor: '#f59e0b',
            backgroundColor: 'transparent',
            borderDash: [6, 4],
            pointRadius: 2.5,
            borderWidth: 2,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: textColor } },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${this.formatUsd(Number(ctx.parsed.y))}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor },
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              callback: (val) => this.formatUsd(Number(val)),
            },
          },
        },
      },
    });
  }

  private renderComparisonBarChart(
    canvas: HTMLCanvasElement,
    stats: ReturnType<typeof this.financeService.monthlyStats>,
    dark: boolean,
    palette: AccentChartPalette,
  ): void {
    this.comparisonChart?.destroy();

    const textColor = dark ? '#d1e8de' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';

    this.comparisonChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: stats.map((s) => s.month),
        datasets: [
          {
            label: 'Presupuesto',
            data: stats.map((s) => s.budgetAllocatedUsd),
            backgroundColor: dark ? palette.barDark : palette.barLight,
            borderRadius: 6,
          },
          {
            label: 'Gasto Cloud',
            data: stats.map((s) => s.cloudSpendUsd),
            backgroundColor: dark ? 'rgba(56, 189, 248, 0.72)' : 'rgba(2, 132, 199, 0.75)',
            borderRadius: 6,
          },
          {
            label: 'Fuga detectada',
            data: stats.map((s) => s.detectedWasteUsd),
            backgroundColor: dark ? 'rgba(244, 63, 94, 0.85)' : 'rgba(225, 29, 72, 0.82)',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: textColor } },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${this.formatUsd(Number(ctx.parsed.y))}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor },
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              callback: (val) => this.formatUsd(Number(val)),
            },
          },
        },
      },
    });
  }
}
