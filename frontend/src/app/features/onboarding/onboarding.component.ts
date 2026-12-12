import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { BudgetAllocationFrequency } from '../finance/models/finance.model';
import { FinanceService } from '../finance/services/finance.service';
import { DataSourceType } from '../radar/models/radar.model';

interface ServiceOption {
  type: DataSourceType;
  badge: string;
  title: string;
  description: string;
  essential?: boolean;
}

@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './onboarding.component.html',
})
export class OnboardingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly financeService = inject(FinanceService);
  private readonly router = inject(Router);

  readonly isSaving = signal(false);
  readonly submitted = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly selectedSourcesSet = signal<Set<DataSourceType>>(
    new Set([
      'CLOUD_BILLING_CUR',
      'EC2_COMPUTE',
      'RDS_DATABASES',
      'BEDROCK_GENAI',
    ]),
  );

  readonly frequencies: BudgetAllocationFrequency[] = ['Mensual', 'Trimestral', 'Anual'];

  readonly serviceOptions: ServiceOption[] = [
    {
      type: 'CLOUD_BILLING_CUR',
      badge: 'CUR',
      title: '1. AWS Billing CUR',
      description: 'Cost & Usage Report consolidado por cuenta y etiquetas Owner.',
      essential: true,
    },
    {
      type: 'EC2_COMPUTE',
      badge: 'EC2',
      title: '2. Amazon EC2',
      description: 'Instancias de cómputo, CPU promedio y horas ociosas 24/7.',
      essential: true,
    },
    {
      type: 'RDS_DATABASES',
      badge: 'RDS',
      title: '3. Amazon RDS',
      description: 'Bases de datos SQL sobredimensionadas o encendidas en dev/staging.',
      essential: true,
    },
    {
      type: 'EBS_STORAGE',
      badge: 'EBS',
      title: '4. Amazon EBS',
      description: 'Volúmenes unattached y bloques de almacenamiento huérfanos.',
    },
    {
      type: 'S3_OBJECTS',
      badge: 'S3',
      title: '5. Amazon S3',
      description: 'Buckets Standard sin reglas de Lifecycle o transición a IA/Glacier.',
    },
    {
      type: 'VPC_NAT_TRANSFER',
      badge: 'NAT',
      title: '6. NAT Gateway',
      description: 'Tráfico saliente masivo sin Gateway VPC Endpoint hacia S3.',
    },
    {
      type: 'ELB_EIP_NETWORK',
      badge: 'ELB',
      title: '7. ELB & Elastic IPs',
      description: 'Balanceadores sin tráfico y direcciones IP elásticas sin asociar.',
    },
    {
      type: 'LAMBDA_SERVERLESS',
      badge: 'Lambda',
      title: '8. AWS Lambda',
      description: 'Invocaciones, memoria sobreasignada y tormentas de reintentos.',
    },
    {
      type: 'CLOUDWATCH_LOGS',
      badge: 'Logs',
      title: '9. CloudWatch Logs',
      description: 'Ingesta excesiva en nivel debug sin política de retención.',
    },
    {
      type: 'BEDROCK_GENAI',
      badge: 'Bedrock',
      title: '10. Amazon Bedrock',
      description: 'Consumo de tokens GenAI y enrutamiento de modelos premium.',
      essential: true,
    },
  ];

  readonly selectedCount = computed(() => this.selectedSourcesSet().size);

  readonly form = this.fb.nonNullable.group({
    costCenter: ['Plataforma Cloud AWS • FinOps', [Validators.required, Validators.minLength(2)]],
    amountUsd: [165000, [Validators.required, Validators.min(1)]],
    frequency: ['Mensual' as BudgetAllocationFrequency, [Validators.required]],
    nextResetDay: [1, [Validators.required, Validators.min(1), Validators.max(28)]],
    warningThresholdPct: [80, [Validators.required, Validators.min(50), Validators.max(99)]],
    criticalThresholdPct: [100, [Validators.required, Validators.min(70), Validators.max(150)]],
  });

  constructor() {
    effect(() => {
      const cfg = this.financeService.scheduledBudget();
      this.form.patchValue(
        {
          costCenter: cfg.costCenter,
          amountUsd: cfg.amountUsd,
          frequency: cfg.frequency,
          nextResetDay: cfg.nextResetDay,
          warningThresholdPct: cfg.warningThresholdPct,
          criticalThresholdPct: cfg.criticalThresholdPct,
        },
        { emitEvent: false },
      );
      if (cfg.selectedSources && cfg.selectedSources.length > 0 && cfg.onboardingCompleted) {
        this.selectedSourcesSet.set(new Set(cfg.selectedSources));
      }
    });
  }

  ngOnInit(): void {
    this.financeService.ensureSummaryLoaded().subscribe();
  }

  isSelected(type: DataSourceType): boolean {
    return this.selectedSourcesSet().has(type);
  }

  toggleSource(type: DataSourceType): void {
    this.errorMessage.set(null);
    this.selectedSourcesSet.update((curr) => {
      const next = new Set(curr);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }

  selectAll(): void {
    this.errorMessage.set(null);
    this.selectedSourcesSet.set(new Set(this.serviceOptions.map((s) => s.type)));
  }

  selectEssentials(): void {
    this.errorMessage.set(null);
    this.selectedSourcesSet.set(
      new Set(this.serviceOptions.filter((s) => s.essential).map((s) => s.type)),
    );
  }

  clearSelection(): void {
    this.selectedSourcesSet.set(new Set());
  }

  submitOnboarding(): void {
    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Verifica los parámetros iniciales de tu presupuesto Cloud.');
      return;
    }

    const selectedSources = Array.from(this.selectedSourcesSet());
    if (selectedSources.length < 2) {
      this.errorMessage.set(
        'Selecciona al menos 2 servicios AWS para habilitar la carga de CSV y correlación en el Radar.',
      );
      return;
    }

    const raw = this.form.getRawValue();
    const warning = Number(raw.warningThresholdPct);
    const critical = Math.max(warning + 5, Number(raw.criticalThresholdPct));

    this.isSaving.set(true);
    this.financeService
      .saveScheduledBudget({
        enabled: true,
        costCenter: raw.costCenter.trim(),
        amountUsd: Number(raw.amountUsd),
        frequency: raw.frequency,
        nextResetDay: Number(raw.nextResetDay),
        warningThresholdPct: warning,
        criticalThresholdPct: critical,
        onboardingCompleted: true,
        selectedSources,
      })
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigate(['/app/radar']);
        },
        error: () => {
          this.errorMessage.set(
            'No se pudo guardar la configuración inicial en el servidor. Intenta nuevamente.',
          );
        },
      });
  }
}
