import { computed, Injectable, signal } from '@angular/core';
import {
  ExpenseCategory,
  ExpenseItem,
  ManualIncomeEntry,
  MonthlyFinanceStat,
  ScheduledIncomeConfig,
} from '../models/finance.model';

const INITIAL_MONTHLY_STATS: MonthlyFinanceStat[] = [
  { month: 'Ene', income: 34000, expenses: 24800, budgetBalance: 42500 },
  { month: 'Feb', income: 35500, expenses: 26100, budgetBalance: 51900 },
  { month: 'Mar', income: 36000, expenses: 29400, budgetBalance: 58500 },
  { month: 'Abr', income: 38500, expenses: 27900, budgetBalance: 69100 },
  { month: 'May', income: 37000, expenses: 31200, budgetBalance: 74900 },
  { month: 'Jun', income: 40500, expenses: 33400, budgetBalance: 82000 },
  { month: 'Jul', income: 39000, expenses: 35800, budgetBalance: 85200 },
  { month: 'Ago', income: 41200, expenses: 34100, budgetBalance: 92300 },
  { month: 'Sep', income: 42000, expenses: 36900, budgetBalance: 97400 },
  { month: 'Oct', income: 44500, expenses: 35200, budgetBalance: 106700 },
  { month: 'Nov', income: 43800, expenses: 38100, budgetBalance: 112400 },
  { month: 'Dic', income: 46500, expenses: 34250, budgetBalance: 124650 },
];

const INITIAL_EXPENSES: ExpenseItem[] = [
  { id: 1, name: 'Renta departamento', category: 'Vivienda', amount: 11500, date: '2026-12-01' },
  { id: 2, name: 'Supermercado semanal', category: 'Alimentación', amount: 3450, date: '2026-12-02' },
  { id: 3, name: 'Plan fibra óptica 500Mb', category: 'Servicios', amount: 699, date: '2026-12-03' },
  { id: 4, name: 'Gasolina y movilidad', category: 'Transporte', amount: 2150, date: '2026-12-04' },
  { id: 5, name: 'Gimnasio y consulta médica', category: 'Salud', amount: 1850, date: '2026-12-05' },
  { id: 6, name: 'Suscripción AWS / Cloud Labs', category: 'Suscripciones', amount: 1450, date: '2026-12-05' },
  { id: 7, name: 'Curso certificación Solutions Architect', category: 'Educación', amount: 2890, date: '2026-12-06' },
  { id: 8, name: 'Cena de equipo', category: 'Entretenimiento', amount: 1620, date: '2026-12-06' },
  { id: 9, name: 'Electricidad y agua', category: 'Servicios', amount: 1180, date: '2026-12-07' },
  { id: 10, name: 'Streaming y música', category: 'Suscripciones', amount: 480, date: '2026-12-08' },
  { id: 11, name: 'Farmacia y vitaminas', category: 'Salud', amount: 740, date: '2026-12-08' },
  { id: 12, name: 'Café y coworking', category: 'Alimentación', amount: 980, date: '2026-12-09' },
];

const INITIAL_MANUAL_INCOMES: ManualIncomeEntry[] = [
  { id: 1, source: 'Consultoría Cloud AWS', amount: 8500, date: '2026-12-04' },
  { id: 2, source: 'Bono de productividad Q4', amount: 6000, date: '2026-12-01' },
  { id: 3, source: 'Reembolso de viáticos', amount: 1950, date: '2026-11-26' },
];

@Injectable({ providedIn: 'root' })
export class FinanceService {
  private readonly monthlyStatsSignal = signal<MonthlyFinanceStat[]>(INITIAL_MONTHLY_STATS);
  private readonly expensesSignal = signal<ExpenseItem[]>(INITIAL_EXPENSES);
  private readonly scheduledIncomeSignal = signal<ScheduledIncomeConfig>({
    enabled: true,
    amount: 32000,
    frequency: 'Quincenal',
    nextDepositDay: 15,
    source: 'Nómina principal',
  });
  private readonly manualIncomesSignal = signal<ManualIncomeEntry[]>(INITIAL_MANUAL_INCOMES);

  readonly monthlyStats = this.monthlyStatsSignal.asReadonly();
  readonly expenses = this.expensesSignal.asReadonly();
  readonly scheduledIncome = this.scheduledIncomeSignal.asReadonly();
  readonly manualIncomes = this.manualIncomesSignal.asReadonly();

  readonly currentBudget = computed(() => {
    const stats = this.monthlyStatsSignal();
    return stats.length > 0 ? stats[stats.length - 1].budgetBalance : 0;
  });

  readonly currentMonthIncome = computed(() => {
    const stats = this.monthlyStatsSignal();
    return stats.length > 0 ? stats[stats.length - 1].income : 0;
  });

  readonly currentMonthExpenses = computed(() => {
    const stats = this.monthlyStatsSignal();
    return stats.length > 0 ? stats[stats.length - 1].expenses : 0;
  });

  readonly totalExpensesList = computed(() =>
    this.expensesSignal().reduce((sum, item) => sum + item.amount, 0),
  );

  readonly netMonthlySavings = computed(
    () => this.currentMonthIncome() - this.currentMonthExpenses(),
  );

  addExpense(name: string, category: ExpenseCategory, amount: number): ExpenseItem {
    const current = this.expensesSignal();
    const nextId = current.length > 0 ? Math.max(...current.map((e) => e.id)) + 1 : 1;
    const item: ExpenseItem = {
      id: nextId,
      name: name.trim(),
      category,
      amount,
      date: new Date().toISOString().slice(0, 10),
    };

    this.expensesSignal.update((list) => [item, ...list]);
    this.adjustLatestMonth(0, amount, -amount);
    return item;
  }

  deleteExpense(id: number): void {
    const target = this.expensesSignal().find((e) => e.id === id);
    if (!target) {
      return;
    }
    this.expensesSignal.update((list) => list.filter((e) => e.id !== id));
    this.adjustLatestMonth(0, -target.amount, target.amount);
  }

  addManualIncome(source: string, amount: number): ManualIncomeEntry {
    const current = this.manualIncomesSignal();
    const nextId = current.length > 0 ? Math.max(...current.map((i) => i.id)) + 1 : 1;
    const entry: ManualIncomeEntry = {
      id: nextId,
      source: source.trim(),
      amount,
      date: new Date().toISOString().slice(0, 10),
    };

    this.manualIncomesSignal.update((list) => [entry, ...list]);
    this.adjustLatestMonth(amount, 0, amount);
    return entry;
  }

  saveScheduledIncome(config: ScheduledIncomeConfig): void {
    this.scheduledIncomeSignal.set({ ...config });
  }

  private adjustLatestMonth(incomeDelta: number, expenseDelta: number, budgetDelta: number): void {
    this.monthlyStatsSignal.update((stats) => {
      if (stats.length === 0) {
        return stats;
      }
      const lastIndex = stats.length - 1;
      return stats.map((item, idx) =>
        idx === lastIndex
          ? {
              ...item,
              income: Math.max(0, item.income + incomeDelta),
              expenses: Math.max(0, item.expenses + expenseDelta),
              budgetBalance: item.budgetBalance + budgetDelta,
            }
          : item,
      );
    });
  }
}
