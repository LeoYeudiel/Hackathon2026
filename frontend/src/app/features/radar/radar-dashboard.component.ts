import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { ThemeService } from '../../core/services/theme.service';
import {
  DataSourceType,
  ExecutiveFinding,
  PlantShiftEfficiencyPoint,
  ShiftDayChartPoint,
  SourceUploadSummary,
} from './models/radar.model';
import { RadarService } from './services/radar.service';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

interface SourceCardMeta {
  type: DataSourceType;
  title: string;
  subtitle: string;
  accept: string;
  sampleName: string;
  badge: string;
}

@Component({
  selector: 'app-radar-dashboard',
  standalone: true,
  templateUrl: './radar-dashboard.component.html',
})
export class RadarDashboardComponent implements OnInit, OnDestroy {
  readonly radarService = inject(RadarService);
  private readonly themeService = inject(ThemeService);

  private readonly shiftDayCanvas =
    viewChild<ElementRef<HTMLCanvasElement>>('shiftDayChartCanvas');
  private readonly energyCanvas =
    viewChild<ElementRef<HTMLCanvasElement>>('energyChartCanvas');

  private shiftDayChart: Chart | null = null;
  private energyChart: Chart | null = null;

  readonly rowFilter = signal<'ANOMALIES' | 'ALL'>('ANOMALIES');
  readonly expandedSqlRank = signal<number | null>(null);
  readonly draggingSource = signal<DataSourceType | null>(null);

  readonly sourceCards: SourceCardMeta[] = [
    {
      type: 'INVOICES_CSV',
      title: '1. Facturas Operativas',
      subtitle: 'Gastos por proveedor, turno, planta y costo unitario',
      accept: '.csv,text/csv',
      sampleName: 'facturas_operativas.csv',
      badge: 'CSV',
    },
    {
      type: 'INVENTORY',
      title: '2. Inventario e Insumos',
      subtitle: 'Consumo real, merma registrada y SKU por turno',
      accept: '.json,.csv,application/json,text/csv',
      sampleName: 'inventario_insumos.json',
      badge: 'JSON / CSV',
    },
    {
      type: 'ENERGY_LOGISTICS_JSON',
      title: '3. Energía y Logística',
      subtitle: 'Consumo kWh, entregas completadas y minutos ociosos',
      accept: '.json,application/json',
      sampleName: 'energia_logistica.json',
      badge: 'JSON',
    },
  ];

  readonly visibleRows = computed(() => {
    const rows = this.radarService.analysis()?.correlatedRows ?? [];
    return this.rowFilter() === 'ANOMALIES'
      ? rows.filter((r) => r.anomalous)
      : rows;
  });

  readonly loadedSourcesCount = computed(() => {
    const sources = this.radarService.status()?.sources ?? [];
    return sources.filter((s) => s.recordCount > 0).length;
  });

  constructor() {
    effect(() => {
      const analysis = this.radarService.analysis();
      const dark = this.themeService.isDark();
      const shiftCanvas = this.shiftDayCanvas()?.nativeElement;
      const engCanvas = this.energyCanvas()?.nativeElement;

      if (analysis && shiftCanvas) {
        this.renderShiftDayChart(shiftCanvas, analysis.charts.shiftDayComparison, dark);
      }
      if (analysis && engCanvas) {
        this.renderEnergyChart(engCanvas, analysis.charts.plantEfficiency, dark);
      }
    });
  }

  ngOnInit(): void {
    this.radarService.fetchStatus().subscribe({
      next: (status) => {
        if (status.hasLatestAnalysis) {
          this.radarService.fetchLatestAnalysis().subscribe({ error: () => undefined });
        }
      },
      error: () => {
        this.radarService.errorMessage.set(
          'No se pudo conectar con el backend en http://localhost:8081. Inicia Spring Boot para cargar fuentes reales.',
        );
      },
    });
  }

  ngOnDestroy(): void {
    this.shiftDayChart?.destroy();
    this.energyChart?.destroy();
  }

  getSourceSummary(type: DataSourceType): SourceUploadSummary | undefined {
    return this.radarService.status()?.sources.find((s) => s.sourceType === type);
  }

  onDragOver(event: DragEvent, type: DataSourceType): void {
    event.preventDefault();
    this.draggingSource.set(type);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.draggingSource.set(null);
  }

  onDrop(event: DragEvent, type: DataSourceType): void {
    event.preventDefault();
    this.draggingSource.set(null);
    const file = event.dataTransfer?.files?.item(0);
    if (file) {
      this.uploadFile(type, file);
    }
  }

  onFileSelected(event: Event, type: DataSourceType): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0);
    if (file) {
      this.uploadFile(type, file);
      input.value = '';
    }
  }

  uploadFile(type: DataSourceType, file: File): void {
    this.radarService.uploadSource(type, file).subscribe({
      error: (err) => {
        const detail = err?.error?.detail || 'Error al procesar el archivo. Verifica el formato CSV/JSON.';
        this.radarService.errorMessage.set(detail);
      },
    });
  }

  loadDemo(): void {
    this.radarService.loadDemoAndAnalyze().subscribe({
      error: () => {
        this.radarService.errorMessage.set(
          'No se pudo ejecutar la demo en el backend. Verifica que Spring Boot esté activo.',
        );
      },
    });
  }

  runAnalysis(): void {
    this.radarService.analyze().subscribe({
      error: (err) => {
        const detail = err?.error?.detail || 'No se pudo completar el análisis cruzado.';
        this.radarService.errorMessage.set(detail);
      },
    });
  }

  downloadSample(type: DataSourceType, fileName: string): void {
    this.radarService.downloadSampleFile(type).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = fileName;
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.radarService.errorMessage.set('No se pudo descargar el archivo de ejemplo.');
      },
    });
  }

  toggleSql(rank: number): void {
    this.expandedSqlRank.update((curr) => (curr === rank ? null : rank));
  }

  metricEntries(finding: ExecutiveFinding): Array<{ key: string; value: string }> {
    return Object.entries(finding.supportingMetrics ?? {}).map(([key, value]) => ({
      key,
      value,
    }));
  }

  severityBadgeClass(severity: string): string {
    switch (severity.toUpperCase()) {
      case 'CRITICO':
        return 'border-rose-400/50 bg-rose-500/15 text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/20 dark:text-rose-200';
      case 'ALTO':
        return 'border-amber-400/50 bg-amber-500/15 text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-200';
      default:
        return 'border-teal-400/50 bg-teal-500/15 text-teal-900 dark:border-teal-400/35 dark:bg-teal-500/20 dark:text-teal-200';
    }
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0,
    }).format(value);
  }

  private renderShiftDayChart(
    canvas: HTMLCanvasElement,
    points: ShiftDayChartPoint[],
    dark: boolean,
  ): void {
    this.shiftDayChart?.destroy();

    const textColor = dark ? '#b7dcd0' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';

    this.shiftDayChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: points.map((p) => p.label),
        datasets: [
          {
            type: 'bar',
            label: 'Gasto promedio (MXN)',
            data: points.map((p) => p.avgInvoiceSpendMxn),
            backgroundColor: points.map((p) =>
              p.anomalous
                ? dark
                  ? 'rgba(244, 63, 94, 0.80)'
                  : 'rgba(225, 29, 72, 0.82)'
                : dark
                  ? 'rgba(16, 185, 129, 0.72)'
                  : 'rgba(5, 150, 105, 0.75)',
            ),
            borderRadius: 7,
            yAxisID: 'y',
          },
          {
            type: 'line',
            label: 'Entregas promedio',
            data: points.map((p) => p.avgDeliveries),
            borderColor: dark ? '#34d399' : '#0f766e',
            backgroundColor: dark ? '#34d399' : '#0f766e',
            pointRadius: 4,
            borderWidth: 2.5,
            tension: 0.3,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: textColor } },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor, maxRotation: 25, minRotation: 0 },
          },
          y: {
            position: 'left',
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              callback: (v) => this.formatCurrency(Number(v)),
            },
          },
          y1: {
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: {
              color: textColor,
              callback: (v) => `${v} ent.`,
            },
          },
        },
      },
    });
  }

  private renderEnergyChart(
    canvas: HTMLCanvasElement,
    points: PlantShiftEfficiencyPoint[],
    dark: boolean,
  ): void {
    this.energyChart?.destroy();

    const textColor = dark ? '#b7dcd0' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';

    this.energyChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: points.map((p) => p.label),
        datasets: [
          {
            label: 'kWh por entrega',
            data: points.map((p) => p.avgKwhPerDelivery),
            backgroundColor: points.map((p) =>
              p.anomalous
                ? dark
                  ? 'rgba(251, 146, 60, 0.85)'
                  : 'rgba(217, 119, 6, 0.85)'
                : dark
                  ? 'rgba(20, 184, 166, 0.72)'
                  : 'rgba(13, 148, 136, 0.78)',
            ),
            borderRadius: 7,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: textColor } },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const pt = points[ctx.dataIndex];
                return pt ? `Tiempo muerto prom: ${pt.avgIdleMinutes} min` : '';
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor },
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              callback: (v) => `${v} kWh`,
            },
          },
        },
      },
    });
  }
}
