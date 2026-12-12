import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { RadarService } from '../../radar/services/radar.service';
import { FinanceService } from './finance.service';

describe('FinanceService', () => {
  let service: FinanceService;
  let radarService: RadarService;
  let httpMock: HttpTestingController;

  const mockSummary = {
    budgetConfig: {
      enabled: true,
      amountUsd: 165000,
      frequency: 'Mensual' as const,
      nextResetDay: 1,
      costCenter: 'Plataforma Cloud AWS',
      warningThresholdPct: 80,
      criticalThresholdPct: 100,
      onboardingCompleted: true,
      selectedSources: ['CLOUD_BILLING_CUR', 'EC2_COMPUTE', 'BEDROCK_GENAI'] as const,
    },
    spendItems: [
      {
        id: 1,
        name: 'Clúster EC2',
        category: 'EC2 Compute' as const,
        environment: 'staging' as const,
        amountUsd: 140000,
        wasteUsd: 35000,
        date: '2026-12-12',
        origin: 'Manual' as const,
      },
    ],
    allocations: [
      {
        id: 1,
        source: 'Créditos AWS',
        amountUsd: 15000,
        date: '2026-12-01',
      },
    ],
    monthlyStats: [
      {
        month: 'Dic',
        budgetAllocatedUsd: 165000,
        cloudSpendUsd: 140000,
        forecastSpendUsd: 149800,
        detectedWasteUsd: 35000,
        availableBudgetUsd: 25000,
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FinanceService);
    radarService = TestBed.inject(RadarService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should load summary from backend and compute budget alert', () => {
    service.loadSummary().subscribe(() => {
      expect(service.currentBudget()).toBe(25000);
      expect(service.budgetAlert().level).toBe('warning');
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/finance/summary`);
    expect(req.request.method).toBe('GET');
    req.flush(mockSummary);
  });

  it('should persist spend item and budget config against backend API', () => {
    service.addCloudSpend('NAT Extra', 'NAT & Network', 'dev', 2000).subscribe();

    const postReq = httpMock.expectOne(`${environment.apiUrl}/finance/spend-items`);
    expect(postReq.request.method).toBe('POST');
    postReq.flush({
      id: 2,
      name: 'NAT Extra',
      category: 'NAT & Network',
      environment: 'dev',
      amountUsd: 2000,
      wasteUsd: 400,
      date: '2026-12-12',
      origin: 'Manual',
    });

    const refreshReq = httpMock.expectOne(`${environment.apiUrl}/finance/summary`);
    refreshReq.flush(mockSummary);
  });

  it('should reflect resolved Radar findings as recovered savings', () => {
    service.loadSummary().subscribe();
    httpMock.expectOne(`${environment.apiUrl}/finance/summary`).flush(mockSummary);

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
        serviceEfficiency: [],
        wasteByCategory: [],
      },
      correlatedRows: [],
      sources: [],
    });

    expect(service.isSyncedWithRadar()).toBeTrue();
    expect(service.currentMonthSpend()).toBe(150000);

    radarService.setFindingStatus(1, 'RESUELTO');
    const patchReq = httpMock.expectOne(
      `${environment.apiUrl}/radar/analysis/FIN-SYNC01/findings/1/status`,
    );
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ '1': 'RESUELTO' });

    expect(service.recoveredSavingsUsd()).toBe(25000);
    expect(service.currentMonthSpend()).toBe(125000);
  });
});
