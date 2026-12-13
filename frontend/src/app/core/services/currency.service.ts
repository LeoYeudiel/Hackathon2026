import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthSessionStore } from './auth-session.store';
import { I18nService } from './i18n.service';

export type SupportedCurrency = 'USD' | 'EUR' | 'MXN';

interface ExchangeRatesDto {
  base: string;
  rates: Record<string, number>;
  live: boolean;
  source: string;
  rateDate: string;
  fetchedAt: string;
}

const DEFAULT_RATES: Record<SupportedCurrency, number> = {
  USD: 1,
  EUR: 0.92,
  MXN: 19.8,
};

@Injectable({ providedIn: 'root' })
export class CurrencyService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly sessionStore = inject(AuthSessionStore);
  private readonly i18n = inject(I18nService);

  private readonly currencySignal = signal<SupportedCurrency>('USD');
  private readonly ratesSignal = signal<Record<SupportedCurrency, number>>(DEFAULT_RATES);
  private readonly isLiveSignal = signal(false);
  private readonly sourceSignal = signal('Fallback FinOps');
  private readonly rateDateSignal = signal('');
  private ratesRequested = false;

  readonly currency = this.currencySignal.asReadonly();
  readonly rates = this.ratesSignal.asReadonly();
  readonly isLiveRate = this.isLiveSignal.asReadonly();
  readonly rateSource = this.sourceSignal.asReadonly();
  readonly rateDate = this.rateDateSignal.asReadonly();

  readonly currentRate = computed(() => this.ratesSignal()[this.currencySignal()] ?? 1);

  readonly rateBadgeText = computed(() => {
    const code = this.currencySignal();
    if (code === 'USD') {
      return '1 USD = 1.00 USD';
    }
    const rate = this.currentRate();
    return `1 USD = ${rate.toFixed(2)} ${code}`;
  });

  ensureRatesLoaded(): void {
    if (this.ratesRequested || !this.http) {
      return;
    }
    this.ratesRequested = true;
    this.refreshRates();
  }

  refreshRates(): void {
    if (!this.http) {
      return;
    }
    this.http
      .get<ExchangeRatesDto>(`${environment.apiUrl}/public/exchange-rates`)
      .pipe(
        tap((resp) => {
          if (!resp?.rates) {
            return;
          }
          const eur = Number(resp.rates['EUR']);
          const mxn = Number(resp.rates['MXN']);
          this.ratesSignal.set({
            USD: 1,
            EUR: Number.isFinite(eur) && eur > 0 ? eur : DEFAULT_RATES.EUR,
            MXN: Number.isFinite(mxn) && mxn > 0 ? mxn : DEFAULT_RATES.MXN,
          });
          this.isLiveSignal.set(Boolean(resp.live));
          this.sourceSignal.set(resp.source || 'Fallback FinOps');
          this.rateDateSignal.set(resp.rateDate || '');
        }),
        catchError(() => of(null)),
      )
      .subscribe();
  }

  setCurrency(nextCurrency: SupportedCurrency, persist = true): void {
    const normalized = this.normalizeCurrency(nextCurrency);
    this.currencySignal.set(normalized);

    const currentUser = this.sessionStore.currentUser();
    if (currentUser) {
      this.sessionStore.currentUser.set({ ...currentUser, currency: normalized });
    }

    if (persist && this.http && this.sessionStore.authMode() === 'cognito') {
      this.http
        .patch(`${environment.apiUrl}/users/me/preferences`, { currency: normalized })
        .subscribe({ error: () => undefined });
    }
  }

  hydrateFromBackend(currency?: string | null): void {
    if (!currency) {
      return;
    }
    this.currencySignal.set(this.normalizeCurrency(currency));
  }

  convertFromUsd(amountUsd: number): number {
    if (!Number.isFinite(amountUsd)) {
      return 0;
    }
    return amountUsd * this.currentRate();
  }

  convertToUsd(amountInActiveCurrency: number): number {
    if (!Number.isFinite(amountInActiveCurrency)) {
      return 0;
    }
    const rate = this.currentRate();
    return rate > 0 ? amountInActiveCurrency / rate : amountInActiveCurrency;
  }

  formatFromUsd(amountUsd: number, maxFractionDigits = 0): string {
    return this.formatConverted(this.convertFromUsd(amountUsd), maxFractionDigits);
  }

  formatConverted(amountInActiveCurrency: number, maxFractionDigits = 0): string {
    const code = this.currencySignal();
    const locale = this.i18n.intlLocale();
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      currencyDisplay: code === 'MXN' ? 'narrowSymbol' : 'symbol',
      maximumFractionDigits: maxFractionDigits,
    }).format(amountInActiveCurrency);
  }

  private normalizeCurrency(raw: string): SupportedCurrency {
    const upper = raw.trim().toUpperCase();
    if (upper === 'EUR' || upper === 'MXN') {
      return upper;
    }
    return 'USD';
  }
}
