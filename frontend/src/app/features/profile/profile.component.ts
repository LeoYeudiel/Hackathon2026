import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { CurrencyService, SupportedCurrency } from '../../core/services/currency.service';
import { AppLanguage, I18nService } from '../../core/services/i18n.service';
import { ThemeService } from '../../core/services/theme.service';
import { AccentPickerComponent } from '../../shared/components/accent-picker/accent-picker.component';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import { localizeActivityItem } from './activity-localizer';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ThemeToggleComponent, AccentPickerComponent, TranslatePipe],
  templateUrl: './profile.component.html',
})
export class ProfileComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly authService = inject(AuthService);
  readonly themeService = inject(ThemeService);
  readonly currencyService = inject(CurrencyService);
  readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  readonly savedMessage = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly isSaving = signal(false);
  readonly roleFeedback = signal<string | null>(null);
  readonly isSwitchingRole = signal(false);
  readonly submitted = signal(false);

  readonly userInitials = computed(() => {
    const fullName = this.authService.currentUser()?.fullName ?? 'Usuario';
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'U';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  });

  readonly localizedActivity = computed(() => {
    const lang = this.i18n.lang();
    this.currencyService.currency();
    this.currencyService.rates();
    return this.authService
      .recentActivity()
      .map((item) => localizeActivityItem(item, lang, (usd) => this.currencyService.formatFromUsd(usd)));
  });

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    phone: ['', [Validators.maxLength(30)]],
    currency: ['USD' as 'MXN' | 'USD' | 'EUR', [Validators.required]],
    bio: ['', [Validators.maxLength(300)]],
  });

  constructor() {
    effect(() => {
      const user = this.authService.currentUser();
      const activeCurrency = this.currencyService.currency();
      if (user) {
        this.form.patchValue(
          {
            fullName: user.fullName,
            phone: user.phone ?? '',
            currency: activeCurrency,
            bio: user.bio ?? '',
          },
          { emitEvent: false },
        );
      }
    });
  }

  onCurrencySelect(event: Event): void {
    const code = (event.target as HTMLSelectElement).value as SupportedCurrency;
    this.currencyService.setCurrency(code);
  }

  onLanguageSelect(event: Event): void {
    const lang = (event.target as HTMLSelectElement).value as AppLanguage;
    this.i18n.setLanguage(lang);
  }

  ngOnInit(): void {
    this.authService.loadRecentActivity();
  }

  hasError(field: 'fullName' | 'phone'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  saveProfile(): void {
    this.submitted.set(true);
    this.savedMessage.set(null);
    this.saveError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.isSaving.set(true);
    this.authService
      .saveProfile({
        fullName: raw.fullName.trim(),
        phone: raw.phone.trim(),
        currency: raw.currency,
        bio: raw.bio.trim(),
      })
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (result) => {
          if (result.success) {
            this.savedMessage.set(result.message);
          } else {
            this.saveError.set(result.message);
          }
        },
        error: () => {
          this.saveError.set(this.i18n.t('profile.errSaveServer'));
        },
      });
  }

  toggleRole(): void {
    this.roleFeedback.set(null);
    this.isSwitchingRole.set(true);
    this.authService
      .toggleRole()
      .pipe(finalize(() => this.isSwitchingRole.set(false)))
      .subscribe({
        next: (result) => this.roleFeedback.set(result.message),
      });
  }

  logout(): void {
    this.authService.logout();
    void this.router.navigate(['/auth/login']);
  }
}
