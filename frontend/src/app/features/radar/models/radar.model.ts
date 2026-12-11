export type DataSourceType = 'INVOICES_CSV' | 'INVENTORY' | 'ENERGY_LOGISTICS_JSON';

export interface SourceUploadSummary {
  sourceType: DataSourceType;
  displayName: string;
  fileName: string | null;
  s3Key: string | null;
  storedInS3: boolean;
  recordCount: number;
  status: string;
  uploadedAt: string | null;
}

export interface AwsPipelineStatus {
  s3IngestionEnabled: boolean;
  s3Bucket: string;
  athenaEnabled: boolean;
  athenaDatabase: string;
  bedrockEnabled: boolean;
  bedrockModelId: string;
  activeEngineLabel: string;
}

export interface RadarStatusResponse {
  awsStatus: AwsPipelineStatus;
  sources: SourceUploadSummary[];
  readyToAnalyze: boolean;
  hasLatestAnalysis: boolean;
}

export interface RadarKpis {
  totalOperationalSpendMxn: number;
  estimatedLeakageMxn: number;
  leakagePercentage: number;
  totalWasteUnits: number;
  totalDeliveries: number;
  crossSourceRecordsAnalyzed: number;
  anomaliesDetectedCount: number;
}

export interface ExecutiveFinding {
  rank: number;
  severity: 'CRITICO' | 'ALTO' | 'MEDIO' | string;
  title: string;
  executiveSummary: string;
  rootCause: string;
  recommendation: string;
  financialImpactMxn: number;
  deltaPercentage: number;
  sourcesCrossed: string[];
  evidenceSql: string;
  supportingMetrics: Record<string, string>;
}

export interface ShiftDayChartPoint {
  label: string;
  dayOfWeek: string;
  shift: string;
  avgInvoiceSpendMxn: number;
  avgDeliveries: number;
  avgWasteUnits: number;
  anomalous: boolean;
}

export interface PlantShiftEfficiencyPoint {
  label: string;
  plantId: string;
  shift: string;
  avgKwhPerDelivery: number;
  avgIdleMinutes: number;
  avgCostPerDeliveryMxn: number;
  anomalous: boolean;
}

export interface LeakageCategoryPoint {
  category: string;
  amountMxn: number;
  sharePercentage: number;
}

export interface CorrelatedOperationRow {
  date: string;
  dayOfWeek: string;
  shift: string;
  plantId: string;
  supplier: string;
  invoiceAmountMxn: number;
  consumedQty: number;
  wasteQty: number;
  kwhConsumed: number;
  deliveriesCompleted: number;
  idleMinutes: number;
  costPerDeliveryMxn: number;
  kwhPerDelivery: number;
  anomalyScore: number;
  anomalous: boolean;
  anomalyReason: string;
}

export interface RadarChartsData {
  shiftDayComparison: ShiftDayChartPoint[];
  plantEfficiency: PlantShiftEfficiencyPoint[];
  leakageByCategory: LeakageCategoryPoint[];
}

export interface RadarAnalysisResponse {
  analysisId: string;
  analyzedAt: string;
  executionEngine: string;
  usedAthena: boolean;
  usedBedrock: boolean;
  awsStatus: AwsPipelineStatus;
  kpis: RadarKpis;
  topFindings: ExecutiveFinding[];
  charts: RadarChartsData;
  correlatedRows: CorrelatedOperationRow[];
  sources: SourceUploadSummary[];
}
