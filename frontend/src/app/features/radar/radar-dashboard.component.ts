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
import { RouterLink } from '@angular/router';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { AccentChartPalette, ThemeService } from '../../core/services/theme.service';
import { CurrencyService } from '../../core/services/currency.service';
import { I18nService } from '../../core/services/i18n.service';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import { FinanceService } from '../finance/services/finance.service';
import {
  DailySpendPoint,
  DataSourceType,
  ExecutiveFinding,
  FindingRemediationStatus,
  ServiceEfficiencyPoint,
  SourceUploadSummary,
  WasteCategoryPoint,
} from './models/radar.model';
import { RadarService } from './services/radar.service';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

interface SourceCardMeta {
  type: DataSourceType;
  title: string;
  subtitleKey: string;
  accept: string;
  sampleName: string;
  badge: string;
}

@Component({
  selector: 'app-radar-dashboard',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  templateUrl: './radar-dashboard.component.html',
})
export class RadarDashboardComponent implements OnInit, OnDestroy {
  readonly radarService = inject(RadarService);
  readonly financeService = inject(FinanceService);
  readonly currencyService = inject(CurrencyService);
  readonly i18n = inject(I18nService);
  private readonly themeService = inject(ThemeService);

  private readonly dailyTrendCanvas =
    viewChild<ElementRef<HTMLCanvasElement>>('dailyTrendChartCanvas');
  private readonly serviceEfficiencyCanvas =
    viewChild<ElementRef<HTMLCanvasElement>>('serviceEfficiencyChartCanvas');
  private readonly wasteCategoryCanvas =
    viewChild<ElementRef<HTMLCanvasElement>>('wasteCategoryChartCanvas');

  private dailyTrendChart: Chart | null = null;
  private serviceEfficiencyChart: Chart | null = null;
  private wasteCategoryChart: Chart | null = null;

  readonly rowFilter = signal<'ANOMALIES' | 'ALL'>('ANOMALIES');
  readonly resourceSearch = signal('');
  readonly serviceFilter = signal<string>('ALL');
  readonly showUploadGrid = signal(true);
  readonly expandedSqlRank = signal<number | null>(null);
  readonly draggingSource = signal<DataSourceType | null>(null);
  readonly copiedKey = signal<string | null>(null);

  readonly remediationSteps: Array<{ id: FindingRemediationStatus; labelKey: string }> = [
    { id: 'PENDIENTE', labelKey: 'radar.statusPendiente' },
    { id: 'EN_PROGRESO', labelKey: 'radar.statusEnProgreso' },
    { id: 'RESUELTO', labelKey: 'radar.statusResuelto' },
  ];

  readonly sourceCards: SourceCardMeta[] = [
    {
      type: 'CLOUD_BILLING_CUR',
      title: '1. AWS Billing CUR',
      subtitleKey: 'radar.src.CLOUD_BILLING_CUR',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '01_aws_billing_cur.csv',
      badge: 'CUR',
    },
    {
      type: 'EC2_COMPUTE',
      title: '2. Amazon EC2',
      subtitleKey: 'radar.src.EC2_COMPUTE',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '02_ec2_compute.csv',
      badge: 'EC2',
    },
    {
      type: 'RDS_DATABASES',
      title: '3. Amazon RDS',
      subtitleKey: 'radar.src.RDS_DATABASES',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '03_rds_databases.csv',
      badge: 'RDS',
    },
    {
      type: 'EBS_STORAGE',
      title: '4. Amazon EBS',
      subtitleKey: 'radar.src.EBS_STORAGE',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '04_ebs_storage.csv',
      badge: 'EBS',
    },
    {
      type: 'S3_OBJECTS',
      title: '5. Amazon S3',
      subtitleKey: 'radar.src.S3_OBJECTS',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '05_s3_objects.csv',
      badge: 'S3',
    },
    {
      type: 'VPC_NAT_TRANSFER',
      title: '6. NAT Gateway',
      subtitleKey: 'radar.src.VPC_NAT_TRANSFER',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '06_vpc_nat_transfer.csv',
      badge: 'NAT',
    },
    {
      type: 'ELB_EIP_NETWORK',
      title: '7. ELB & Elastic IPs',
      subtitleKey: 'radar.src.ELB_EIP_NETWORK',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '07_elb_eip_network.csv',
      badge: 'ELB',
    },
    {
      type: 'LAMBDA_SERVERLESS',
      title: '8. AWS Lambda',
      subtitleKey: 'radar.src.LAMBDA_SERVERLESS',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '08_lambda_serverless.csv',
      badge: 'Lambda',
    },
    {
      type: 'CLOUDWATCH_LOGS',
      title: '9. CloudWatch Logs',
      subtitleKey: 'radar.src.CLOUDWATCH_LOGS',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '09_cloudwatch_logs.csv',
      badge: 'Logs',
    },
    {
      type: 'BEDROCK_GENAI',
      title: '10. Amazon Bedrock',
      subtitleKey: 'radar.src.BEDROCK_GENAI',
      accept: '.csv,.json,text/csv,application/json',
      sampleName: '10_bedrock_genai.csv',
      badge: 'Bedrock',
    },
  ];

  readonly availableServices = computed(() => {
    const rows = this.radarService.analysis()?.correlatedRows ?? [];
    return Array.from(new Set(rows.map((r) => r.service))).sort();
  });

  readonly visibleRows = computed(() => {
    const rows = this.radarService.analysis()?.correlatedRows ?? [];
    const filter = this.rowFilter();
    const service = this.serviceFilter();
    const term = this.resourceSearch().trim().toLowerCase();

    return rows.filter((row) => {
      if (filter === 'ANOMALIES' && !row.anomalous) {
        return false;
      }
      if (service !== 'ALL' && row.service !== service) {
        return false;
      }
      if (term) {
        const haystack =
          `${row.service} ${row.environment} ${row.resourceId} ${row.resourceType} ${row.ownerTag} ${row.anomalyReason}`.toLowerCase();
        if (!haystack.includes(term)) {
          return false;
        }
      }
      return true;
    });
  });

  readonly activeSourceCards = computed(() => {
    const selected = this.financeService.selectedSources();
    if (!selected || selected.length === 0) {
      return this.sourceCards;
    }
    const allowed = new Set(selected);
    const filtered = this.sourceCards.filter((card) => allowed.has(card.type));
    return filtered.length > 0 ? filtered : this.sourceCards;
  });

  readonly loadedSourcesCount = computed(() => {
    const sources = this.radarService.status()?.sources ?? [];
    const allowed = new Set(this.activeSourceCards().map((c) => c.type));
    return sources.filter((s) => allowed.has(s.sourceType) && s.recordCount > 0).length;
  });

  readonly remediationProgressPct = computed(() => {
    const total = this.radarService.analysis()?.topFindings.length ?? 0;
    if (total === 0) {
      return 0;
    }
    return Math.round((this.radarService.resolvedFindingsCount() / total) * 100);
  });

  constructor() {
    effect(() => {
      const analysis = this.radarService.analysis();
      const dark = this.themeService.isDark();
      const palette = this.themeService.accentPalette();
      this.currencyService.currency();
      this.currencyService.rates();
      this.i18n.lang();
      const trendCanvas = this.dailyTrendCanvas()?.nativeElement;
      const serviceCanvas = this.serviceEfficiencyCanvas()?.nativeElement;
      const wasteCanvas = this.wasteCategoryCanvas()?.nativeElement;

      if (analysis && trendCanvas) {
        this.renderDailyTrendChart(trendCanvas, analysis.charts.dailySpendTrend, dark, palette);
      }
      if (analysis && serviceCanvas) {
        this.renderServiceEfficiencyChart(
          serviceCanvas,
          analysis.charts.serviceEfficiency,
          dark,
          palette,
        );
      }
      if (analysis && wasteCanvas && analysis.charts.wasteByCategory.length > 0) {
        this.renderWasteCategoryChart(
          wasteCanvas,
          analysis.charts.wasteByCategory,
          dark,
          palette,
        );
      }
    });
  }

  ngOnInit(): void {
    this.financeService.ensureSummaryLoaded().subscribe();
    this.radarService.fetchStatus().subscribe({
      next: (status) => {
        if (status.hasLatestAnalysis) {
          this.radarService.fetchLatestAnalysis().subscribe({ error: () => undefined });
        } else {
          this.radarService.analysis.set(null);
          this.radarService.findingStatuses.set({});
        }
      },
      error: () => {
        this.radarService.errorMessage.set(this.i18n.t('radar.errBackend'));
      },
    });
  }

  ngOnDestroy(): void {
    this.dailyTrendChart?.destroy();
    this.serviceEfficiencyChart?.destroy();
    this.wasteCategoryChart?.destroy();
  }

  toggleUploadGrid(): void {
    this.showUploadGrid.update((open) => !open);
  }

  onResourceSearchInput(event: Event): void {
    this.resourceSearch.set((event.target as HTMLInputElement).value);
  }

  onServiceFilterChange(event: Event): void {
    this.serviceFilter.set((event.target as HTMLSelectElement).value);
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
        const detail = err?.error?.detail || this.i18n.t('radar.errUpload');
        this.radarService.errorMessage.set(detail);
      },
    });
  }

  runAnalysis(): void {
    this.radarService.analyze().subscribe({
      error: (err) => {
        const detail = err?.error?.detail || this.i18n.t('radar.errAnalyze');
        this.radarService.errorMessage.set(detail);
      },
    });
  }

  toggleSql(rank: number): void {
    this.expandedSqlRank.update((curr) => (curr === rank ? null : rank));
  }

  setFindingStatus(rank: number, status: FindingRemediationStatus): void {
    this.radarService.setFindingStatus(rank, status);
  }

  buildRemediationCli(finding: ExecutiveFinding): string {
    const context = `${finding.title} ${finding.sourcesCrossed.join(' ')}`.toLowerCase();
    if (context.includes('bedrock') || context.includes('token')) {
      return 'aws bedrock list-inference-profiles --region us-east-2 --query "inferenceProfileSummaries[].{id:inferenceProfileId,status:status}"';
    }
    if (context.includes('ebs') || context.includes('unattached')) {
      return 'aws ec2 describe-volumes --filters Name=status,Values=available --query "Volumes[].{Id:VolumeId,SizeGiB:Size,Type:VolumeType}"';
    }
    if (context.includes('nat') || context.includes('vpc')) {
      return 'aws ec2 create-vpc-endpoint --vpc-id <VPC_ID> --service-name com.amazonaws.us-east-2.s3 --route-table-ids <RTB_ID>';
    }
    if (context.includes('s3') || context.includes('lifecycle')) {
      return 'aws s3api put-bucket-lifecycle-configuration --bucket <BUCKET_NAME> --lifecycle-configuration file://lifecycle-ia.json';
    }
    if (context.includes('lambda')) {
      return 'aws lambda put-function-event-invoke-config --function-name <FN_NAME> --maximum-retry-attempts 1';
    }
    if (context.includes('cloudwatch') || context.includes('log')) {
      return 'aws logs put-retention-policy --log-group-name <LOG_GROUP> --retention-in-days 14';
    }
    if (context.includes('elb') || context.includes('eip') || context.includes('balanceador')) {
      return 'aws ec2 describe-addresses --query "Addresses[?AssociationId==null].[PublicIp,AllocationId]" && aws elbv2 describe-load-balancers --query "LoadBalancers[*].LoadBalancerArn"';
    }
    if (context.includes('rds')) {
      return 'aws rds stop-db-instance --db-instance-identifier <DB_DEV_ID>';
    }
    if (context.includes('ec2')) {
      return 'aws ec2 stop-instances --instance-ids <IDLE_EC2_IDS>';
    }
    return 'aws resourcegroupstaggingapi get-resources --tag-filters Key=Owner';
  }

  copyText(key: string, text: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => undefined);
    }
    this.copiedKey.set(key);
    setTimeout(() => {
      if (this.copiedKey() === key) {
        this.copiedKey.set(null);
      }
    }, 1800);
  }

  metricEntries(finding: ExecutiveFinding): Array<{ key: string; value: string }> {
    return Object.entries(finding.supportingMetrics ?? {}).map(([key, value]) => ({
      key,
      value: this.formatMetricValue(value),
    }));
  }

  private formatMetricValue(value: string): string {
    const match = /^\$([0-9,.]+)\s*USD$/i.exec(value.trim());
    if (match) {
      const parsed = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(parsed)) {
        return this.currencyService.formatFromUsd(parsed);
      }
    }
    return value;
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

  wasteCategoryColor(index: number, palette: AccentChartPalette): string {
    const colors = [
      '#e11d48',
      '#f59e0b',
      palette.primaryHex,
      palette.secondaryHex,
      '#6366f1',
      '#06b6d4',
    ];
    return colors[index % colors.length];
  }

  formatUsd(value: number): string {
    return this.currencyService.formatFromUsd(value);
  }

  formatUsdMentions(text: string): string {
    if (!text) {
      return text;
    }
    return text.replace(/\$([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)\s*USD/gi, (full, num) => {
      const parsed = Number(String(num).replace(/,/g, ''));
      return Number.isFinite(parsed) ? this.currencyService.formatFromUsd(parsed) : full;
    });
  }

  translateSeverity(severity: string): string {
    switch (severity.toUpperCase()) {
      case 'CRITICO':
        return this.i18n.t('radar.severityCritico');
      case 'ALTO':
        return this.i18n.t('radar.severityAlto');
      default:
        return this.i18n.t('radar.severityMedio');
    }
  }

  translateWasteCategory(category: string): string {
    switch (category) {
      case 'Ociosidad 24/7 & Rightsizing':
        return this.i18n.t('radar.catIdle');
      case 'Red, Serverless & Logs':
        return this.i18n.t('radar.catNetLogs');
      case 'GenAI Bedrock Tokens':
        return this.i18n.t('radar.catBedrock');
      case 'Zombis & Sin Etiquetas':
        return this.i18n.t('radar.catZombies');
      default:
        return category;
    }
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat(this.i18n.intlLocale()).format(value);
  }

  private renderDailyTrendChart(
    canvas: HTMLCanvasElement,
    points: DailySpendPoint[],
    dark: boolean,
    palette: AccentChartPalette,
  ): void {
    this.dailyTrendChart?.destroy();

    const textColor = dark ? '#d1e8de' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';
    const code = this.currencyService.currency();

    this.dailyTrendChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: points.map((p) => p.date.slice(5)),
        datasets: [
          {
            type: 'bar',
            label: `${this.i18n.t('radar.chartDailyActual')} (${code})`,
            data: points.map((p) => this.currencyService.convertFromUsd(p.actualCostUsd)),
            backgroundColor: points.map((p) =>
              p.anomalous
                ? dark
                  ? 'rgba(244, 63, 94, 0.80)'
                  : 'rgba(225, 29, 72, 0.82)'
                : dark
                  ? palette.barDark
                  : palette.barLight,
            ),
            borderRadius: 6,
          },
          {
            type: 'line',
            label: `${this.i18n.t('radar.chartDailyBaseline')} (${code})`,
            data: points.map((p) => this.currencyService.convertFromUsd(p.baselineCostUsd)),
            borderColor: dark ? palette.primaryHex : palette.secondaryHex,
            backgroundColor: 'transparent',
            pointRadius: 2,
            borderWidth: 2.5,
            tension: 0.25,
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
              label: (ctx) =>
                ` ${ctx.dataset.label}: ${this.currencyService.formatConverted(Number(ctx.parsed.y))}`,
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
              callback: (v) => this.currencyService.formatConverted(Number(v)),
            },
          },
        },
      },
    });
  }

  private renderServiceEfficiencyChart(
    canvas: HTMLCanvasElement,
    points: ServiceEfficiencyPoint[],
    dark: boolean,
    palette: AccentChartPalette,
  ): void {
    this.serviceEfficiencyChart?.destroy();

    const textColor = dark ? '#d1e8de' : '#1e4638';
    const gridColor = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(6, 78, 59, 0.12)';
    const code = this.currencyService.currency();

    this.serviceEfficiencyChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: points.map((p) => `${p.service} (${p.environment})`),
        datasets: [
          {
            label: `${this.i18n.t('radar.chartServiceTotal')} (${code})`,
            data: points.map((p) => this.currencyService.convertFromUsd(p.totalCostUsd)),
            backgroundColor: dark ? palette.barDark : palette.barLight,
            borderRadius: 6,
          },
          {
            label: `${this.i18n.t('radar.chartServiceWaste')} (${code})`,
            data: points.map((p) => this.currencyService.convertFromUsd(p.wasteCostUsd)),
            backgroundColor: dark ? 'rgba(244, 63, 94, 0.85)' : 'rgba(225, 29, 72, 0.82)',
            borderRadius: 6,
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
              label: (ctx) =>
                ` ${ctx.dataset.label}: ${this.currencyService.formatConverted(Number(ctx.parsed.y))}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor, maxRotation: 30, minRotation: 0 },
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              callback: (v) => this.currencyService.formatConverted(Number(v)),
            },
          },
        },
      },
    });
  }

  private renderWasteCategoryChart(
    canvas: HTMLCanvasElement,
    categories: WasteCategoryPoint[],
    dark: boolean,
    palette: AccentChartPalette,
  ): void {
    this.wasteCategoryChart?.destroy();

    const textColor = dark ? '#d1e8de' : '#1e4638';

    this.wasteCategoryChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: categories.map((c) => this.translateWasteCategory(c.category)),
        datasets: [
          {
            data: categories.map((c) => this.currencyService.convertFromUsd(c.amountUsd)),
            backgroundColor: categories.map((_, idx) => this.wasteCategoryColor(idx, palette)),
            borderColor: dark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.90)',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: textColor, boxWidth: 12, padding: 12 },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const item = categories[ctx.dataIndex];
                return ` ${this.translateWasteCategory(item.category)}: ${this.formatUsd(item.amountUsd)} (${item.sharePercentage}%)`;
              },
            },
          },
        },
      },
    });
  }
}
