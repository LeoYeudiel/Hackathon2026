import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { RadarDashboardComponent } from './radar-dashboard.component';

describe('RadarDashboardComponent', () => {
  let fixture: ComponentFixture<RadarDashboardComponent>;
  let component: RadarDashboardComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RadarDashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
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
        athenaDatabase: 'radar_fugas_db',
        bedrockEnabled: false,
        bedrockModelId: 'us.anthropic.claude-3-5-sonnet-20241022-v2:0',
        activeEngineLabel: 'Motor Analítico Local (Listo para conectar AWS)',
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

  it('should render title and 3 source upload cards', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Radar de Fugas Silenciosas');
    expect(compiled.textContent).toContain('1. Facturas Operativas');
    expect(compiled.textContent).toContain('2. Inventario e Insumos');
    expect(compiled.textContent).toContain('3. Energía y Logística');
  });

  it('should load demo and render Top 3 executive findings', () => {
    component.loadDemo();

    const demoReq = httpMock.expectOne(`${environment.apiUrl}/radar/demo/load`);
    demoReq.flush({
      analysisId: 'RAD-TEST01',
      analyzedAt: '2026-12-11T19:00:00Z',
      executionEngine: 'Ingesta Local • Motor Cruce Multi-Fuente • Síntesis Ejecutiva Automática',
      usedAthena: false,
      usedBedrock: false,
      awsStatus: {
        s3IngestionEnabled: false,
        s3Bucket: 'hackathon-aws-media-bucket',
        athenaEnabled: false,
        athenaDatabase: 'radar_fugas_db',
        bedrockEnabled: false,
        bedrockModelId: 'us.anthropic.claude-3-5-sonnet-20241022-v2:0',
        activeEngineLabel: 'Motor Analítico Local',
      },
      kpis: {
        totalOperationalSpendMxn: 512000,
        estimatedLeakageMxn: 48200,
        leakagePercentage: 9.4,
        totalWasteUnits: 290,
        totalDeliveries: 1180,
        crossSourceRecordsAnalyzed: 30,
        anomaliesDetectedCount: 7,
      },
      topFindings: [
        {
          rank: 1,
          severity: 'CRITICO',
          title: 'Turno Nocturno los Martes dispara el gasto +39% sin más entregas',
          executiveSummary: 'Sube el gasto sin aumento en entregas.',
          rootCause: 'Merma elevada en película termoencogible.',
          recommendation: 'Auditar requisiciones del turno nocturno.',
          financialImpactMxn: 26000,
          deltaPercentage: 39,
          sourcesCrossed: ['Facturas CSV', 'Inventario JSON', 'Energía & Logística JSON'],
          evidenceSql: 'SELECT * FROM radar_fugas_db.vw_cruce_operativo_diario;',
          supportingMetrics: { 'Gasto promedio': '$22,638 MXN' },
        },
      ],
      charts: {
        shiftDayComparison: [],
        plantEfficiency: [],
        leakageByCategory: [],
      },
      correlatedRows: [],
      sources: [],
    });

    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Top 3 Hallazgos Ejecutivos');
    expect(compiled.textContent).toContain('Turno Nocturno los Martes');
  });
});
