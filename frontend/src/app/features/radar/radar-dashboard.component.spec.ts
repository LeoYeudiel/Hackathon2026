import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { RadarDashboardComponent } from './radar-dashboard.component';

describe('RadarDashboardComponent', () => {
  let fixture: ComponentFixture<RadarDashboardComponent>;
  let component: RadarDashboardComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RadarDashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(RadarDashboardComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const financeReq = httpMock.expectOne(`${environment.apiUrl}/finance/summary`);
    financeReq.flush({
      budgetConfig: {
        enabled: true,
        amountUsd: 165000,
        frequency: 'Mensual',
        nextResetDay: 1,
        costCenter: 'Plataforma Cloud AWS',
        warningThresholdPct: 80,
        criticalThresholdPct: 100,
        onboardingCompleted: true,
        selectedSources: [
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
        ],
      },
      spendItems: [],
      allocations: [],
      monthlyStats: [],
    });

    const statusReq = httpMock.expectOne(`${environment.apiUrl}/radar/status`);
    statusReq.flush({
      awsStatus: {
        s3IngestionEnabled: false,
        s3Bucket: 'hackathon-aws-media-bucket',
        athenaEnabled: false,
        athenaDatabase: 'cloud_finops_radar_db',
        bedrockEnabled: false,
        bedrockModelId: 'us.anthropic.claude-3-5-haiku-20241022-v1:0',
        activeEngineLabel: 'Motor Streaming FinOps Local (Listo para AWS)',
      },
      sources: [],
      readyToAnalyze: false,
      hasLatestAnalysis: false,
    });
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should render FinOps title and all 10 AWS source upload cards', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Radar FinOps de Fugas en Nube AWS');
    expect(compiled.textContent).toContain('1. AWS Billing CUR');
    expect(compiled.textContent).toContain('2. Amazon EC2');
    expect(compiled.textContent).toContain('10. Amazon Bedrock');
  });

  it('should upload CSV sources immediately updating status, run analysis, and persist finding remediation', () => {
    const csvFile = new File(['record_id,date,cost_usd\n'], '01_aws_billing_cur.csv', { type: 'text/csv' });
    component.uploadFile('CLOUD_BILLING_CUR', csvFile);

    const uploadReq = httpMock.expectOne(`${environment.apiUrl}/radar/sources/CLOUD_BILLING_CUR`);
    expect(uploadReq.request.method).toBe('POST');
    uploadReq.flush({
      sourceType: 'CLOUD_BILLING_CUR',
      displayName: '1. Facturación AWS CUR',
      serviceName: 'AWS Billing CUR',
      fileName: '01_aws_billing_cur.csv',
      s3Key: 'local://cur.csv',
      storedInS3: false,
      recordCount: 150,
      statusMessage: 'Cargado',
      uploadedAt: '2026-12-12T17:00:00Z',
    });

    const refreshStatusReq = httpMock.expectOne(`${environment.apiUrl}/radar/status`);
    refreshStatusReq.flush({
      awsStatus: {
        s3IngestionEnabled: false,
        s3Bucket: 'hackathon-aws-media-bucket',
        athenaEnabled: false,
        athenaDatabase: 'cloud_finops_radar_db',
        bedrockEnabled: false,
        bedrockModelId: 'us.anthropic.claude-3-5-haiku-20241022-v1:0',
        activeEngineLabel: 'Motor Streaming FinOps Local',
      },
      sources: [
        {
          sourceType: 'CLOUD_BILLING_CUR',
          displayName: '1. Facturación AWS CUR',
          serviceName: 'AWS Billing CUR',
          fileName: '01_aws_billing_cur.csv',
          s3Key: 'local://cur.csv',
          storedInS3: false,
          recordCount: 150,
          statusMessage: 'Cargado',
          uploadedAt: '2026-12-12T17:00:00Z',
        },
      ],
      readyToAnalyze: false,
      hasLatestAnalysis: false,
    });

    fixture.detectChanges();
    expect(component.loadedSourcesCount()).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Cargado');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('150 reg.');

    component.runAnalysis();

    const analyzeReq = httpMock.expectOne(`${environment.apiUrl}/radar/analyze`);
    analyzeReq.flush({
      analysisId: 'FIN-TEST01',
      analyzedAt: '2026-12-12T17:00:00Z',
      executionEngine: 'Streaming Local',
      usedAthena: false,
      usedBedrock: false,
      awsStatus: {
        s3IngestionEnabled: false,
        s3Bucket: 'hackathon-aws-media-bucket',
        athenaEnabled: false,
        athenaDatabase: 'cloud_finops_radar_db',
        bedrockEnabled: false,
        bedrockModelId: 'us.anthropic.claude-3-5-haiku-20241022-v1:0',
        activeEngineLabel: 'Motor Streaming FinOps Local',
      },
      kpis: {
        totalCloudSpendUsd: 1850000,
        estimatedWasteUsd: 642000,
        wastePercentage: 34.7,
        annualizedSavingsUsd: 7704000,
        untaggedSpendUsd: 210000,
        totalRecordsAnalyzed: 1000000,
        resourcesEvaluated: 420,
        anomaliesDetectedCount: 198,
      },
      topFindings: [
        {
          rank: 1,
          severity: 'CRITICO',
          title: 'EC2 y RDS No-Prod operando 24/7 al 5.4% CPU desperdician $280,000 USD',
          executiveSummary: 'Instancias m6i.2xlarge y db.r6g.2xlarge encendidas sin auto-stop.',
          rootCause: 'Entornos dev/staging sin AWS Instance Scheduler.',
          recommendation: 'Activar Instance Scheduler y rightsizing.',
          financialImpactUsd: 280000,
          annualizedSavingsUsd: 3360000,
          deltaPercentage: 62.5,
          sourcesCrossed: ['AWS Billing CUR', 'Amazon EC2', 'Amazon RDS'],
          evidenceSql: 'SELECT * FROM cloud_finops_radar_db.vw_cloud_finops_efficiency;',
          supportingMetrics: { 'CPU promedio': '5.4%' },
        },
      ],
      charts: {
        dailySpendTrend: [],
        serviceEfficiency: [],
        wasteByCategory: [
          {
            category: 'Cómputo OCIOSO',
            amountUsd: 280000,
            sharePercentage: 43.6,
          },
        ],
      },
      correlatedRows: [],
      sources: [],
    });

    const statusesReq = httpMock.expectOne(
      `${environment.apiUrl}/radar/analysis/FIN-TEST01/findings/status`,
    );
    statusesReq.flush({ '1': 'PENDIENTE' });

    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('1 Hallazgo Ejecutivo FinOps Detectado');
    expect(compiled.textContent).toContain('1,000,000 registros procesados');
    expect(compiled.textContent).toContain('EC2 y RDS No-Prod operando 24/7');
    expect(compiled.textContent).toContain('Distribución de Desperdicio por Categoría FinOps');
    expect(compiled.textContent).toContain('Cómputo OCIOSO');

    component.setFindingStatus(1, 'RESUELTO');
    const patchReq = httpMock.expectOne(
      `${environment.apiUrl}/radar/analysis/FIN-TEST01/findings/1/status`,
    );
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ '1': 'RESUELTO' });

    fixture.detectChanges();
    expect(component.radarService.resolvedSavingsUsd()).toBe(280000);
    expect(compiled.textContent).toContain('Ahorro recuperado: $280,000/mes');
  });
});
