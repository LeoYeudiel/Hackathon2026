import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AuthSessionStore } from './auth-session.store';

export type ThemeMode = 'light' | 'dark';

export type AccentPresetId =
  | 'emerald'
  | 'teal'
  | 'blue'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'custom';

export interface AccentPresetOption {
  id: Exclude<AccentPresetId, 'custom'>;
  label: string;
  swatchHex: string;
  darkHex: string;
  softLight: string;
  softDark: string;
  secondaryHex: string;
}

export interface AccentChartPalette {
  primaryHex: string;
  primaryDarkHex: string;
  secondaryHex: string;
  fillLight: string;
  fillDark: string;
  barLight: string;
  barDark: string;
}

export const ACCENT_PRESETS: AccentPresetOption[] = [
  {
    id: 'emerald',
    label: 'Esmeralda',
    swatchHex: '#10b981',
    darkHex: '#059669',
    softLight: 'rgba(16, 185, 129, 0.18)',
    softDark: 'rgba(16, 185, 129, 0.24)',
    secondaryHex: '#0f766e',
  },
  {
    id: 'teal',
    label: 'Océano Teal',
    swatchHex: '#14b8a6',
    darkHex: '#0d9488',
    softLight: 'rgba(20, 184, 166, 0.18)',
    softDark: 'rgba(20, 184, 166, 0.24)',
    secondaryHex: '#0284c7',
  },
  {
    id: 'blue',
    label: 'Azul Cloud',
    swatchHex: '#3b82f6',
    darkHex: '#2563eb',
    softLight: 'rgba(59, 130, 246, 0.18)',
    softDark: 'rgba(59, 130, 246, 0.24)',
    secondaryHex: '#0891b2',
  },
  {
    id: 'indigo',
    label: 'Índigo',
    swatchHex: '#6366f1',
    darkHex: '#4f46e5',
    softLight: 'rgba(99, 102, 241, 0.18)',
    softDark: 'rgba(99, 102, 241, 0.24)',
    secondaryHex: '#8b5cf6',
  },
  {
    id: 'amber',
    label: 'Ámbar AWS',
    swatchHex: '#f59e0b',
    darkHex: '#d97706',
    softLight: 'rgba(245, 158, 11, 0.18)',
    softDark: 'rgba(245, 158, 11, 0.24)',
    secondaryHex: '#ea580c',
  },
  {
    id: 'rose',
    label: 'Coral',
    swatchHex: '#f43f5e',
    darkHex: '#e11d48',
    softLight: 'rgba(244, 63, 94, 0.18)',
    softDark: 'rgba(244, 63, 94, 0.24)',
    secondaryHex: '#db2777',
  },
];

const DEFAULT_ACCENT: AccentPresetId = 'emerald';
const DEFAULT_CUSTOM_HEX = '#10b981';

const CUSTOM_CSS_VAR_KEYS = [
  '--accent-50',
  '--accent-100',
  '--accent-200',
  '--accent-300',
  '--accent-400',
  '--accent-500',
  '--accent-600',
  '--accent-700',
  '--accent-800',
  '--accent-900',
  '--accent-950',
  '--accent-mesh-1',
  '--accent-mesh-2',
  '--accent-mesh-3',
  '--accent-mesh-4',
  '--accent-bg-light-start',
  '--accent-bg-light-mid',
  '--accent-bg-light-end',
  '--accent-bg-dark-start',
  '--accent-bg-dark-mid',
  '--accent-bg-dark-end',
  '--accent-forest-light',
  '--accent-forest-dark',
  '--accent-shadow-rgb',
] as const;

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly sessionStore = inject(AuthSessionStore);

  private readonly themeSignal = signal<ThemeMode>(this.getInitialTheme());
  private readonly accentSignal = signal<AccentPresetId>(DEFAULT_ACCENT);
  private readonly customAccentHexSignal = signal<string>(DEFAULT_CUSTOM_HEX);

  readonly theme = this.themeSignal.asReadonly();
  readonly isDark = computed(() => this.themeSignal() === 'dark');
  readonly accent = this.accentSignal.asReadonly();
  readonly customAccentHex = this.customAccentHexSignal.asReadonly();
  readonly presets = ACCENT_PRESETS;

  readonly accentPalette = computed<AccentChartPalette>(() => {
    const active = this.accentSignal();
    if (active === 'custom') {
      const hex = this.customAccentHexSignal();
      const rgb = hexToRgb(hex) ?? { r: 16, g: 185, b: 129 };
      const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
      const darkRgb = hslToRgb(h, Math.min(95, s + 4), Math.max(24, l - 10));
      const secRgb = hslToRgb((h + 26) % 360, Math.min(90, s), Math.max(28, l - 8));
      const darkHex = rgbToHex(darkRgb);
      const secondaryHex = rgbToHex(secRgb);

      return {
        primaryHex: hex,
        primaryDarkHex: darkHex,
        secondaryHex,
        fillLight: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.18)`,
        fillDark: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.24)`,
        barLight: `rgba(${darkRgb.r}, ${darkRgb.g}, ${darkRgb.b}, 0.78)`,
        barDark: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.76)`,
      };
    }

    const preset =
      ACCENT_PRESETS.find((item) => item.id === active) ?? ACCENT_PRESETS[0];
    const rgb = hexToRgb(preset.swatchHex) ?? { r: 16, g: 185, b: 129 };
    const darkRgb = hexToRgb(preset.darkHex) ?? { r: 5, g: 150, b: 105 };

    return {
      primaryHex: preset.swatchHex,
      primaryDarkHex: preset.darkHex,
      secondaryHex: preset.secondaryHex,
      fillLight: preset.softLight,
      fillDark: preset.softDark,
      barLight: `rgba(${darkRgb.r}, ${darkRgb.g}, ${darkRgb.b}, 0.78)`,
      barDark: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.76)`,
    };
  });

  constructor() {
    this.applyTheme(this.themeSignal());
    this.applyAccent(this.accentSignal(), this.customAccentHexSignal());
  }

  hydrateFromBackend(
    themeMode?: string | null,
    accentTheme?: string | null,
    customHex?: string | null,
  ): void {
    if (themeMode === 'dark' || themeMode === 'light') {
      this.themeSignal.set(themeMode);
      this.applyTheme(themeMode);
    }

    const normalizedHex = customHex ? normalizeHex(customHex) : null;
    if (normalizedHex) {
      this.customAccentHexSignal.set(normalizedHex);
    }

    if (isValidAccentPreset(accentTheme)) {
      this.accentSignal.set(accentTheme);
      this.applyAccent(accentTheme, this.customAccentHexSignal());
    }
  }

  toggleTheme(): void {
    const next: ThemeMode = this.themeSignal() === 'dark' ? 'light' : 'dark';
    this.setTheme(next);
  }

  setTheme(theme: ThemeMode): void {
    this.themeSignal.set(theme);
    this.applyTheme(theme);
    this.persistToBackend();
  }

  setAccent(preset: AccentPresetId): void {
    this.accentSignal.set(preset);
    this.applyAccent(preset, this.customAccentHexSignal());
    this.persistToBackend();
  }

  setCustomAccent(hex: string): void {
    const normalized = normalizeHex(hex);
    if (!normalized) {
      return;
    }
    this.customAccentHexSignal.set(normalized);
    this.accentSignal.set('custom');
    this.applyAccent('custom', normalized);
    this.persistToBackend();
  }

  resetAccent(): void {
    this.setAccent(DEFAULT_ACCENT);
  }

  private persistToBackend(): void {
    if (!this.http || this.sessionStore.authMode() !== 'cognito') {
      return;
    }
    this.http
      .patch(`${environment.apiUrl}/users/me/preferences`, {
        themeMode: this.themeSignal(),
        accentTheme: this.accentSignal(),
        customAccentHex: this.customAccentHexSignal(),
      })
      .subscribe({ error: () => undefined });
  }

  private getInitialTheme(): ThemeMode {
    try {
      if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // Ignora errores si matchMedia no está disponible
    }
    return 'light';
  }

  private applyTheme(theme: ThemeMode): void {
    const root = this.document?.documentElement;
    if (root) {
      root.classList.toggle('dark', theme === 'dark');
    }
  }

  private applyAccent(preset: AccentPresetId, customHex: string): void {
    const root = this.document?.documentElement;
    if (!root) {
      return;
    }

    root.setAttribute('data-accent', preset);

    if (preset !== 'custom') {
      for (const prop of CUSTOM_CSS_VAR_KEYS) {
        root.style.removeProperty(prop);
      }
      return;
    }

    const rgb = hexToRgb(customHex);
    if (!rgb) {
      return;
    }

    const { h, s } = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const sat = Math.max(35, Math.min(92, s));

    const scale: Array<[string, number, number]> = [
      ['--accent-50', Math.max(25, sat - 18), 96],
      ['--accent-100', Math.max(30, sat - 12), 91],
      ['--accent-200', Math.max(34, sat - 6), 82],
      ['--accent-300', sat, 68],
      ['--accent-400', Math.min(94, sat + 4), 56],
      ['--accent-500', Math.min(94, sat + 6), 44],
      ['--accent-600', Math.min(94, sat + 6), 37],
      ['--accent-700', sat, 30],
      ['--accent-800', Math.max(28, sat - 8), 23],
      ['--accent-900', Math.max(24, sat - 14), 17],
      ['--accent-950', Math.max(22, sat - 18), 11],
    ];

    for (const [cssVar, shadeS, shadeL] of scale) {
      root.style.setProperty(cssVar, formatRgbChannels(hslToRgb(h, shadeS, shadeL)));
    }

    const mesh1 = hslToRgb(h, sat, 48);
    const mesh2 = hslToRgb((h + 24) % 360, sat, 45);
    const mesh3 = hslToRgb((h + 340) % 360, Math.max(30, sat - 10), 46);
    const mesh4 = hslToRgb((h + 15) % 360, sat, 54);
    const forestLight = hslToRgb(h, Math.max(24, sat - 24), 16);
    const forestDark = hslToRgb(h, Math.max(24, sat - 20), 20);
    const shadowRgb = hslToRgb(h, sat, 22);

    root.style.setProperty('--accent-mesh-1', formatRgbChannels(mesh1));
    root.style.setProperty('--accent-mesh-2', formatRgbChannels(mesh2));
    root.style.setProperty('--accent-mesh-3', formatRgbChannels(mesh3));
    root.style.setProperty('--accent-mesh-4', formatRgbChannels(mesh4));
    root.style.setProperty('--accent-forest-light', formatRgbChannels(forestLight));
    root.style.setProperty('--accent-forest-dark', formatRgbChannels(forestDark));
    root.style.setProperty('--accent-shadow-rgb', formatRgbChannels(shadowRgb));

    root.style.setProperty('--accent-bg-light-start', rgbToHex(hslToRgb(h, 58, 94)));
    root.style.setProperty('--accent-bg-light-mid', rgbToHex(hslToRgb((h + 16) % 360, 52, 92)));
    root.style.setProperty('--accent-bg-light-end', rgbToHex(hslToRgb((h + 344) % 360, 48, 94)));

    root.style.setProperty('--accent-bg-dark-start', rgbToHex(hslToRgb(h, 48, 5)));
    root.style.setProperty('--accent-bg-dark-mid', rgbToHex(hslToRgb((h + 14) % 360, 44, 7)));
    root.style.setProperty('--accent-bg-dark-end', rgbToHex(hslToRgb((h + 346) % 360, 42, 8)));
  }
}

function isValidAccentPreset(value: string | null | undefined): value is AccentPresetId {
  return (
    value === 'emerald' ||
    value === 'teal' ||
    value === 'blue' ||
    value === 'indigo' ||
    value === 'amber' ||
    value === 'rose' ||
    value === 'custom'
  );
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function normalizeHex(input: string): string | null {
  const clean = input.trim();
  const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(clean);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const fullMatch = /^#([0-9a-fA-F]{6})$/.exec(clean);
  return fullMatch ? `#${fullMatch[1].toLowerCase()}` : null;
}

function hexToRgb(hex: string): RgbColor | null {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    return null;
  }
  const intVal = Number.parseInt(normalized.slice(1), 16);
  return {
    r: (intVal >> 16) & 255,
    g: (intVal >> 8) & 255,
    b: intVal & 255,
  };
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function formatRgbChannels({ r, g, b }: RgbColor): string {
  return `${Math.round(r)} ${Math.round(g)} ${Math.round(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  h /= 6;

  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;

  if (sn === 0) {
    const val = Math.round(ln * 255);
    return { r: val, g: val, b: val };
  }

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;

  const hue2rgb = (t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };

  return {
    r: Math.round(hue2rgb(hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(hn) * 255),
    b: Math.round(hue2rgb(hn - 1 / 3) * 255),
  };
}
