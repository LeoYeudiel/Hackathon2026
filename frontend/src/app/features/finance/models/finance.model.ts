export type ExpenseCategory =
  | 'Vivienda'
  | 'Alimentación'
  | 'Transporte'
  | 'Servicios'
  | 'Salud'
  | 'Entretenimiento'
  | 'Educación'
  | 'Suscripciones';

export interface ExpenseItem {
  id: number;
  name: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
}

export interface MonthlyFinanceStat {
  month: string;
  income: number;
  expenses: number;
  budgetBalance: number;
}

export type IncomeFrequency = 'Semanal' | 'Quincenal' | 'Mensual';

export interface ScheduledIncomeConfig {
  enabled: boolean;
  amount: number;
  frequency: IncomeFrequency;
  nextDepositDay: number;
  source: string;
}

export interface ManualIncomeEntry {
  id: number;
  source: string;
  amount: number;
  date: string;
}
