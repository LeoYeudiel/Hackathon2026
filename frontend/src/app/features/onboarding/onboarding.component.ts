import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { CurrencyService } from '../../core/services/currency.service';
import { I18nService } from '../../core/services/i18n.service';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import { BudgetAllocationFrequency } from '../finance/models/finance.model';
import { FinanceService } from '../finance/services/finance.service';
import { DataSourceType } from '../radar/models/radar.model';

interface ServiceOption {
  type: DataSourceType;
  badge: string;
  title: string;
  descriptionKey: string;
  essential?: boolean;
}

@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './onboarding.component.html',
})
export class OnboardingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly financeService = inject(FinanceService);
  readonly currencyService = inject(CurrencyService);
  readonly i18n = inject(I18nService);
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
      descriptionKey: 'onboarding.svc.CLOUD_BILLING_CUR',
      essential: true,
    },
    {
      type: 'EC2_COMPUTE',
      badge: 'EC2',
      title: '2. Amazon EC2',
      descriptionKey: 'onboarding.svc.EC2_COMPUTE',
      essential: true,
    },
    {
      type: 'RDS_DATABASES',
      badge: 'RDS',
      title: '3. Amazon RDS',
      descriptionKey: 'onboarding.svc.RDS_DATABASES',
      essential: true,
    },
    {
      type: 'EBS_STORAGE',
      badge: 'EBS',
      title: '4. Amazon EBS',
      descriptionKey: 'onboarding.svc.EBS_STORAGE',
    },
    {
      type: 'S3_OBJECTS',
      badge: 'S3',
      title: '5. Amazon S3',
      descriptionKey: 'onboarding.svc.S3_OBJECTS',
    },
    {
      type: 'VPC_NAT_TRANSFER',
      badge: 'NAT',
      title: '6. NAT Gateway',
      descriptionKey: 'onboarding.svc.VPC_NAT_TRANSFER',
    },
    {
      type: 'ELB_EIP_NETWORK',
      badge: 'ELB',
      title: '7. ELB & Elastic IPs',
      descriptionKey: 'onboarding.svc.ELB_EIP_NETWORK',
    },
    {
      type: 'LAMBDA_SERVERLESS',
      badge: 'Lambda',
      title: '8. AWS Lambda',
      descriptionKey: 'onboarding.svc.LAMBDA_SERVERLESS',
    },
    {
      type: 'CLOUDWATCH_LOGS',
      badge: 'Logs',
      title: '9. CloudWatch Logs',
      descriptionKey: 'onboarding.svc.CLOUDWATCH_LOGS',
    },
    {
      type: 'BEDROCK_GENAI',
      badge: 'Bedrock',
      title: '10. Amazon Bedrock',
      descriptionKey: 'onboarding.svc.BEDROCK_GENAI',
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
      this.currencyService.currency();
      this.currencyService.rates();
      this.form.patchValue(
        {
          costCenter: cfg.costCenter,
          amountUsd: Math.round(this.currencyService.convertFromUsd(cfg.amountUsd)),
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

  get amountEquivalentUsd(): number {
    return Math.round(this.currencyService.convertToUsd(Number(this.form.controls.amountUsd.value || 0)));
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
      this.errorMessage.set(this.i18n.t('onboarding.errInvalid'));
      return;
    }

    const selectedSources = Array.from(this.selectedSourcesSet());
    if (selectedSources.length < 2) {
      this.errorMessage.set(this.i18n.t('onboarding.errMin2'));
      return;
    }

    const raw = this.form.getRawValue();
    const warning = Number(raw.warningThresholdPct);
    const critical = Math.max(warning + 5, Number(raw.criticalThresholdPct));
    const amountUsd = Math.max(1, Math.round(this.currencyService.convertToUsd(Number(raw.amountUsd))));

    this.isSaving.set(true);
    this.financeService
      .saveScheduledBudget({
        enabled: true,
        costCenter: raw.costCenter.trim(),
        amountUsd,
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
          this.errorMessage.set(this.i18n.t('onboarding.errServer'));
        },
      });
  }
}
