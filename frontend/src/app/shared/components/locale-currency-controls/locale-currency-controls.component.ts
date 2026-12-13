import { Component, inject, OnInit } from '@angular/core';
import { CurrencyService, SupportedCurrency } from '../../../core/services/currency.service';
import { AppLanguage, I18nService } from '../../../core/services/i18n.service';

@Component({
  selector: 'app-locale-currency-controls',
  standalone: true,
  template: `
    <div class="flex items-center gap-1.5">
      <!-- Selector rápido de Moneda -->
      <div
        class="glass-inset inline-flex items-center p-0.5"
        role="group"
        [attr.aria-label]="i18n.t('controls.currencyLabel')"
        [title]="
          (currencyService.isLiveRate()
            ? i18n.t('controls.rateLive')
            : i18n.t('controls.rateFallback')) +
          ': ' +
          currencyService.rateBadgeText()
        "
      >
        @for (code of currencies; track code) {
          <button
            type="button"
            (click)="selectCurrency(code)"
            class="rounded-lg px-2 py-1 text-[11px] font-bold transition-colors"
            [class]="
              currencyService.currency() === code
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-[#2b5243] hover:text-[#06241b] dark:text-[#cce5da] dark:hover:text-white'
            "
          >
            {{ code }}
          </button>
        }
      </div>

      <!-- Selector rápido de Idioma -->
      <div
        class="glass-inset inline-flex items-center p-0.5"
        role="group"
        [attr.aria-label]="i18n.t('controls.languageLabel')"
      >
        @for (lang of languages; track lang) {
          <button
            type="button"
            (click)="selectLanguage(lang)"
            class="rounded-lg px-2 py-1 text-[11px] font-bold uppercase transition-colors"
            [class]="
              i18n.lang() === lang
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-[#2b5243] hover:text-[#06241b] dark:text-[#cce5da] dark:hover:text-white'
            "
          >
            {{ lang }}
          </button>
        }
      </div>
    </div>
  `,
})
export class LocaleCurrencyControlsComponent implements OnInit {
  readonly currencyService = inject(CurrencyService);
  readonly i18n = inject(I18nService);

  readonly currencies: SupportedCurrency[] = ['USD', 'EUR', 'MXN'];
  readonly languages: AppLanguage[] = ['es', 'en'];

  ngOnInit(): void {
    this.currencyService.ensureRatesLoaded();
  }

  selectCurrency(code: SupportedCurrency): void {
    this.currencyService.setCurrency(code);
  }

  selectLanguage(lang: AppLanguage): void {
    this.i18n.setLanguage(lang);
  }
}
