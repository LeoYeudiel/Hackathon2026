import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { ThemeService } from '../../core/services/theme.service';
import { ExpenseCategory, IncomeFrequency } from './models/finance.model';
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
  imports: [ReactiveFormsModule],
  templateUrl: './finance-dashboard.component.html',
})
export class FinanceDashboardComponent implements OnDestroy {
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
  readonly selectedCategory = signal<'Todas' | ExpenseCategory>('Todas');
  readonly showExpenseForm = signal(false);
  readonly incomeMode = signal<'manual' | 'scheduled'>('manual');
  readonly incomeFeedback = signal<string | null>(null);

  readonly categories: ExpenseCategory[] = [
    'Vivienda',
    'Alimentación',
    'Transporte',
    'Servicios',
    'Salud',
    'Entretenimiento',
    'Educación',
    'Suscripciones',
  ];

  readonly frequencies: IncomeFrequency[] = ['Semanal', 'Quincenal', 'Mensual'];

  readonly visibleStats = computed(() => {
    const all = this.financeService.monthlyStats();
    const range = this.selectedRange();
    return all.slice(-range);
  });

  readonly filteredExpenses = computed(() => {
    const category = this.selectedCategory();
    const list = this.financeService.expenses();
    return category === 'Todas'
      ? list
      : list.filter((item) => item.category === category);
  });

  readonly expenseForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    category: ['Alimentación' as ExpenseCategory, [Validators.required]],
    amount: [0, [Validators.required, Validators.min(1)]],
  });

  readonly manualIncomeForm = this.fb.nonNullable.group({
    source: ['', [Validators.required, Validators.minLength(2)]],
    amount: [0, [Validators.required, Validators.min(1)]],
  });

  readonly scheduledIncomeForm = this.fb.nonNullable.group({
    enabled: [this.financeService.scheduledIncome().enabled],
    source: [this.financeService.scheduledIncome().source, [Validators.required, Validators.minLength(2)]],
    amount: [this.financeService.scheduledIncome().amount, [Validators.required, Validators.min(1)]],
    frequency: [this.financeService.scheduledIncome().frequency],
    nextDepositDay: [
      this.financeService.scheduledIncome().nextDepositDay,
      [Validators.required, Validators.min(1), Validators.max(28)],
    ],
  });

  constructor() {
    effect(() => {
      const budgetEl = this.budgetCanvas()?.nativeElement;
      const comparisonEl = this.comparisonCanvas()?.nativeElement;
      const stats = this.visibleStats();
      const allStats = this.financeService.monthlyStats();
      const dark = this.themeService.isDark();

      if (budgetEl) {
        this.renderBudgetLineChart(budgetEl, stats, dark);
      }
      if (comparisonEl) {
        this.renderComparisonBarChart(comparisonEl, allStats, dark);
      }
    });
  }

  ngOnDestroy(): void {
    this.budgetChart?.destroy();
    this.comparisonChart?.destroy();
  }

  setRange(range: 6 | 12): void {
    this.selectedRange.set(range);
  }

  onCategoryFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as 'Todas' | ExpenseCategory;
    this.selectedCategory.set(value);
  }

  toggleExpenseForm(): void {
    this.showExpenseForm.update((open) => !open);
  }

  submitExpense(): void {
    if (this.expenseForm.invalid) {
      this.expenseForm.markAllAsTouched();
      return;
    }
    const { name, category, amount } = this.expenseForm.getRawValue();
    this.financeService.addExpense(name, category, Number(amount));
    this.expenseForm.reset({ name: '', category: 'Alimentación', amount: 0 });
    this.showExpenseForm.set(false);
  }

  removeExpense(id: number): void {
    this.financeService.deleteExpense(id);
  }

  submitManualIncome(): void {
    this.incomeFeedback.set(null);
    if (this.manualIncomeForm.invalid) {
      this.manualIncomeForm.markAllAsTouched();
      return;
    }
    const { source, amount } = this.manualIncomeForm.getRawValue();
    this.financeService.addManualIncome(source, Number(amount));
    this.manualIncomeForm.reset({ source: '', amount: 0 });
    this.incomeFeedback.set(
      `Se agregaron ${this.formatCurrency(Number(amount))} de "${source.trim()}" al budget disponible.`,
    );
  }

  submitScheduledIncome(): void {
    this.incomeFeedback.set(null);
    if (this.scheduledIncomeForm.invalid) {
      this.scheduledIncomeForm.markAllAsTouched();
      return;
    }
    const raw = this.scheduledIncomeForm.getRawValue();
    this.financeService.saveScheduledIncome({
      enabled: raw.enabled,
      source: raw.source.trim(),
      amount: Number(raw.amount),
      frequency: raw.frequency,
      nextDepositDay: Number(raw.nextDepositDay),
    });
    this.incomeFeedback.set(
      raw.enabled
        ? `Ingreso programado (${raw.frequency}) por ${this.formatCurrency(Number(raw.amount))} guardado.`
        : 'Ingreso programado pausado.',
    );
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0,
    }).format(value);
  }

  categoryBadgeClass(category: ExpenseCategory): string {
    switch (category) {
      case 'Vivienda':
        return 'bg-emerald-500/15 text-emerald-900 border border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-200 dark:border-emerald-400/25';
      case 'Alimentación':
        return 'bg-lime-500/15 text-lime-900 border border-lime-500/25 dark:bg-lime-400/15 dark:text-lime-200 dark:border-lime-400/25';
      case 'Servicios':
        return 'bg-teal-500/15 text-teal-900 border border-teal-500/25 dark:bg-teal-400/15 dark:text-teal-200 dark:border-teal-400/25';
      case 'Salud':
        return 'bg-rose-500/15 text-rose-800 border border-rose-500/25 dark:bg-rose-400/15 dark:text-rose-200 dark:border-rose-400/25';
      case 'Educación':
        return 'bg-green-500/15 text-green-900 border border-green-500/25 dark:bg-green-400/15 dark:text-green-200 dark:border-green-400/25';
      default:
        return 'bg-white/50 text-[#2b5243] border border-white/60 dark:bg-white/10 dark:text-[#b2d4c6] dark:border-white/15';
    }
  }

  private renderBudgetLineChart(
    canvas: HTMLCanvasElement,
    stats: ReturnType<typeof this.visibleStats>,
    dark: boolean,
  ): void {
    this.budgetChart?.destroy();

    const textColor = dark ? '#b7dcd0' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';

    this.budgetChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: stats.map((s) => s.month),
        datasets: [
          {
            label: 'Budget disponible',
            data: stats.map((s) => s.budgetBalance),
            borderColor: '#10b981',
            backgroundColor: dark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.18)',
            pointBackgroundColor: '#059669',
            pointBorderColor: dark ? '#0b1f18' : '#ffffff',
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
            borderWidth: 2.5,
            fill: true,
            tension: 0.35,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: textColor },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${this.formatCurrency(Number(ctx.parsed.y))}`,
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
              callback: (val) => this.formatCurrency(Number(val)),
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
  ): void {
    this.comparisonChart?.destroy();

    const textColor = dark ? '#b7dcd0' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';

    this.comparisonChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: stats.map((s) => s.month),
        datasets: [
          {
            label: 'Ingresos',
            data: stats.map((s) => s.income),
            backgroundColor: dark ? '#10b981' : '#059669',
            borderRadius: 6,
          },
          {
            label: 'Egresos',
            data: stats.map((s) => s.expenses),
            backgroundColor: dark ? '#f43f5e' : '#be123c',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: textColor },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${this.formatCurrency(Number(ctx.parsed.y))}`,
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
              callback: (val) => this.formatCurrency(Number(val)),
            },
          },
        },
      },
    });
  }
}
