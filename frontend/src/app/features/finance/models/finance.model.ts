import { DataSourceType } from '../../radar/models/radar.model';

export type CloudServiceCategory =
  | 'EC2 Compute'
  | 'RDS Databases'
  | 'EBS Storage'
  | 'S3 Storage'
  | 'NAT & Network'
  | 'ELB & EIP'
  | 'AWS Lambda'
  | 'CloudWatch Logs'
  | 'Amazon Bedrock'
  | 'Soporte & Otros';

export type CloudEnvironment = 'prod' | 'staging' | 'dev' | 'shared';

export interface CloudSpendItem {
  id: number;
  name: string;
  category: CloudServiceCategory;
  environment: CloudEnvironment;
  amountUsd: number;
  wasteUsd: number;
  date: string;
  origin: 'Radar' | 'Manual';
}

export interface MonthlyCloudBudgetStat {
  month: string;
  budgetAllocatedUsd: number;
  cloudSpendUsd: number;
  forecastSpendUsd: number;
  detectedWasteUsd: number;
  availableBudgetUsd: number;
}

export type BudgetAllocationFrequency = 'Mensual' | 'Trimestral' | 'Anual';

export interface ScheduledBudgetConfig {
  enabled: boolean;
  amountUsd: number;
  frequency: BudgetAllocationFrequency;
  nextResetDay: number;
  costCenter: string;
  warningThresholdPct: number;
  criticalThresholdPct: number;
  onboardingCompleted?: boolean;
  selectedSources?: DataSourceType[];
}

export interface ManualBudgetAllocation {
  id: number;
  source: string;
  amountUsd: number;
  date: string;
}

export interface BudgetAlertStatus {
  level: 'ok' | 'warning' | 'critical';
  consumptionPct: number;
  message: string;
}
