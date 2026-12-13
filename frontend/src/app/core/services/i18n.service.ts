import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AppLanguage, TRANSLATIONS } from '../i18n/translations';
import { AuthSessionStore } from './auth-session.store';

export type { AppLanguage } from '../i18n/translations';

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly sessionStore = inject(AuthSessionStore);

  private readonly langSignal = signal<AppLanguage>('es');
  readonly lang = this.langSignal.asReadonly();
  readonly intlLocale = computed(() => (this.langSignal() === 'en' ? 'en-US' : 'es-MX'));

  constructor() {
    this.applyHtmlLang('es');
  }

  setLanguage(nextLang: AppLanguage, persist = true): void {
    const normalized: AppLanguage = nextLang === 'en' ? 'en' : 'es';
    this.langSignal.set(normalized);
    this.applyHtmlLang(normalized);

    const currentUser = this.sessionStore.currentUser();
    if (currentUser) {
      this.sessionStore.currentUser.set({ ...currentUser, language: normalized });
    }

    if (persist && this.http && this.sessionStore.authMode() === 'cognito') {
      this.http
        .patch(`${environment.apiUrl}/users/me/preferences`, { language: normalized })
        .subscribe({ error: () => undefined });
    }
  }

  hydrateFromBackend(language?: string | null): void {
    if (!language) {
      return;
    }
    const normalized: AppLanguage = language.trim().toLowerCase().startsWith('en') ? 'en' : 'es';
    this.langSignal.set(normalized);
    this.applyHtmlLang(normalized);
  }

  t(key: string, params?: Record<string, string | number>): string {
    const activeLang = this.langSignal();
    let template = TRANSLATIONS[activeLang]?.[key] ?? TRANSLATIONS['es'][key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        template = template.replaceAll(`{${k}}`, String(v));
      }
    }
    return template;
  }

  private applyHtmlLang(lang: AppLanguage): void {
    this.document.documentElement.lang = lang;
  }
}
