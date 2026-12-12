export type DataSourceType =
  | 'CLOUD_BILLING_CUR'
  | 'EC2_COMPUTE'
  | 'RDS_DATABASES'
  | 'EBS_STORAGE'
  | 'S3_OBJECTS'
  | 'VPC_NAT_TRANSFER'
  | 'ELB_EIP_NETWORK'
  | 'LAMBDA_SERVERLESS'
  | 'CLOUDWATCH_LOGS'
  | 'BEDROCK_GENAI';

export interface SourceUploadSummary {
  sourceType: DataSourceType;
  displayName: string;
  serviceName: string;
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
  totalCloudSpendUsd: number;
  estimatedWasteUsd: number;
  wastePercentage: number;
  annualizedSavingsUsd: number;
  untaggedSpendUsd: number;
  totalRecordsAnalyzed: number;
  resourcesEvaluated: number;
  anomaliesDetectedCount: number;
}

export type FindingRemediationStatus = 'PENDIENTE' | 'EN_PROGRESO' | 'RESUELTO';

export interface ExecutiveFinding {
  rank: number;
  severity: 'CRITICO' | 'ALTO' | 'MEDIO' | string;
  title: string;
  executiveSummary: string;
  rootCause: string;
  recommendation: string;
  financialImpactUsd: number;
  annualizedSavingsUsd: number;
  deltaPercentage: number;
  sourcesCrossed: string[];
  evidenceSql: string;
  supportingMetrics: Record<string, string>;
}

export interface DailySpendPoint {
  date: string;
  actualCostUsd: number;
  baselineCostUsd: number;
  wasteUsd: number;
  anomalous: boolean;
}

export interface ServiceEfficiencyPoint {
  service: string;
  environment: string;
  totalCostUsd: number;
  wasteCostUsd: number;
  avgUtilizationPct: number;
  anomalyCount: number;
  anomalous: boolean;
}

export interface WasteCategoryPoint {
  category: string;
  amountUsd: number;
  sharePercentage: number;
}

export interface CorrelatedCloudRow {
  date: string;
  accountId: string;
  region: string;
  environment: string;
  service: string;
  resourceId: string;
  resourceType: string;
  ownerTag: string;
  state: string;
  totalCostUsd: number;
  estimatedWasteUsd: number;
  avgCpuPct: number;
  idleHours: number;
  requestsCount: number;
  tokensUsed: number;
  wasteCategory: string;
  anomalyScore: number;
  anomalous: boolean;
  anomalyReason: string;
}

export interface RadarChartsData {
  dailySpendTrend: DailySpendPoint[];
  serviceEfficiency: ServiceEfficiencyPoint[];
  wasteByCategory: WasteCategoryPoint[];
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
  correlatedRows: CorrelatedCloudRow[];
  sources: SourceUploadSummary[];
}
