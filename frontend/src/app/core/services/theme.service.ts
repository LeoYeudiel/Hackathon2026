import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly themeSignal = signal<ThemeMode>(this.getInitialTheme());

  readonly theme = this.themeSignal.asReadonly();
  readonly isDark = computed(() => this.themeSignal() === 'dark');

  constructor() {
    this.applyTheme(this.themeSignal());
  }

  toggleTheme(): void {
    const next: ThemeMode = this.themeSignal() === 'dark' ? 'light' : 'dark';
    this.setTheme(next);
  }

  setTheme(theme: ThemeMode): void {
    this.themeSignal.set(theme);
    this.saveTheme(theme);
    this.applyTheme(theme);
  }

  private getInitialTheme(): ThemeMode {
    try {
      const stored = window.localStorage?.getItem(STORAGE_KEY);
      if (stored === 'dark' || stored === 'light') {
        return stored;
      }
      if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // Ignora errores si localStorage o matchMedia no están disponibles
    }
    return 'light';
  }

  private saveTheme(theme: ThemeMode): void {
    try {
      window.localStorage?.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignora errores de almacenamiento restringido
    }
  }

  private applyTheme(theme: ThemeMode): void {
    const root = this.document?.documentElement;
    if (root) {
      root.classList.toggle('dark', theme === 'dark');
    }
  }
}
