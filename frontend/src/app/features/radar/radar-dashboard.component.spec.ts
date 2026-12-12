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
    localStorage.removeItem('radar_finding_statuses_FIN-TEST01');
    httpMock.verify();
  });

  it('should render FinOps title and all 10 AWS source upload cards', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Radar FinOps de Fugas en Nube AWS');
    expect(compiled.textContent).toContain('1. AWS Billing CUR');
    expect(compiled.textContent).toContain('2. Amazon EC2');
    expect(compiled.textContent).toContain('10. Amazon Bedrock');
  });

  it('should load 1M demo, render wasteByCategory breakdown, and track finding remediation', () => {
    component.loadDemo();

    const demoReq = httpMock.expectOne(`${environment.apiUrl}/radar/demo/load`);
    demoReq.flush({
      analysisId: 'FIN-TEST01',
      analyzedAt: '2026-12-12T17:00:00Z',
      executionEngine: 'Streaming Local • Motor FinOps Multi-Fuente • Síntesis FinOps Automática',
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

    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Top 3 Hallazgos Ejecutivos FinOps');
    expect(compiled.textContent).toContain('1,000,000 registros procesados');
    expect(compiled.textContent).toContain('EC2 y RDS No-Prod operando 24/7');
    expect(compiled.textContent).toContain('Distribución de Desperdicio por Categoría FinOps');
    expect(compiled.textContent).toContain('Cómputo OCIOSO');

    component.setFindingStatus(1, 'RESUELTO');
    fixture.detectChanges();
    expect(component.radarService.resolvedSavingsUsd()).toBe(280000);
    expect(compiled.textContent).toContain('Ahorro recuperado: $280,000/mes');
  });
});
