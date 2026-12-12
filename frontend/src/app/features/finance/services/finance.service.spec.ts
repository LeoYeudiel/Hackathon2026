import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RadarService } from '../../radar/services/radar.service';
import { FinanceService } from './finance.service';

describe('FinanceService', () => {
  let service: FinanceService;
  let radarService: RadarService;

  beforeEach(() => {
    localStorage.removeItem('cloud_budget_config');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FinanceService);
    radarService = TestBed.inject(RadarService);
  });

  afterEach(() => {
    localStorage.removeItem('cloud_budget_config');
  });

  it('should initialize with 12 monthly cloud budget stats and at least 10 AWS spend items', () => {
    expect(service.monthlyStats().length).toBeGreaterThanOrEqual(12);
    expect(service.cloudSpendItems().length).toBeGreaterThanOrEqual(10);
  });

  it('should adjust available cloud budget when adding spend and manual allocation', () => {
    const initialBudget = service.currentBudget();

    service.addCloudSpend('NAT Gateway extra', 'NAT & Network', 'dev', 2000);
    expect(service.currentBudget()).toBe(initialBudget - 2000);

    service.addManualAllocation('Créditos AWS POC', 5000);
    expect(service.currentBudget()).toBe(initialBudget + 3000);
  });

  it('should save scheduled cloud budget and update threshold alerts', () => {
    service.saveScheduledBudget({
      enabled: true,
      amountUsd: 160000,
      frequency: 'Mensual',
      nextResetDay: 1,
      costCenter: 'FinOps Core AWS',
      warningThresholdPct: 80,
      criticalThresholdPct: 100,
    });

    expect(service.scheduledBudget().amountUsd).toBe(160000);
    expect(service.budgetAlert().level).toBe('warning');
  });

  it('should reflect resolved Radar findings as recovered savings in cloud budget', () => {
    radarService.analysis.set({
      analysisId: 'FIN-SYNC01',
      analyzedAt: '2026-12-12T18:00:00Z',
      executionEngine: 'Streaming Local',
      usedAthena: false,
      usedBedrock: false,
      awsStatus: {
        s3IngestionEnabled: false,
        s3Bucket: 'bucket',
        athenaEnabled: false,
        athenaDatabase: 'db',
        bedrockEnabled: false,
        bedrockModelId: 'model',
        activeEngineLabel: 'Local',
      },
      kpis: {
        totalCloudSpendUsd: 150000,
        estimatedWasteUsd: 40000,
        wastePercentage: 26.7,
        annualizedSavingsUsd: 480000,
        untaggedSpendUsd: 12000,
        totalRecordsAnalyzed: 1000,
        resourcesEvaluated: 10,
        anomaliesDetectedCount: 4,
      },
      topFindings: [
        {
          rank: 1,
          severity: 'CRITICO',
          title: 'EC2 ociosas',
          executiveSummary: 'Instancias encendidas',
          rootCause: 'Sin scheduler',
          recommendation: 'Apagar en no-prod',
          financialImpactUsd: 25000,
          annualizedSavingsUsd: 300000,
          deltaPercentage: 50,
          sourcesCrossed: ['Amazon EC2'],
          evidenceSql: 'SELECT 1;',
          supportingMetrics: {},
        },
      ],
      charts: {
        dailySpendTrend: [],
        serviceEfficiency: [
          {
            service: 'Amazon EC2',
            environment: 'dev',
            totalCostUsd: 60000,
            wasteCostUsd: 25000,
            avgUtilizationPct: 6,
            anomalyCount: 2,
            anomalous: true,
          },
        ],
        wasteByCategory: [],
      },
      correlatedRows: [],
      sources: [],
    });

    expect(service.isSyncedWithRadar()).toBeTrue();
    expect(service.currentMonthSpend()).toBe(150000);

    radarService.setFindingStatus(1, 'RESUELTO');
    expect(service.recoveredSavingsUsd()).toBe(25000);
    expect(service.currentMonthSpend()).toBe(125000);
  });
});
