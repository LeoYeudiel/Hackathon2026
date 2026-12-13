import { Component, computed, ElementRef, HostListener, inject, input, signal } from '@angular/core';
import { I18nService } from '../../../core/services/i18n.service';
import { AccentPresetId, ThemeService } from '../../../core/services/theme.service';
import { TranslatePipe } from '../../pipes/translate.pipe';

@Component({
  selector: 'app-accent-picker',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    @if (mode() === 'compact') {
      <div class="relative">
        <button
          type="button"
          (click)="toggleOpen()"
          [attr.aria-expanded]="isOpen()"
          aria-haspopup="dialog"
          aria-label="Configurar color de acento"
          class="inline-flex items-center gap-2 rounded-full border border-white/65 bg-white/50 px-2.5 py-1.5 text-xs font-semibold text-[#163a2e] shadow-sm backdrop-blur-md transition-all hover:border-accent-500/60 dark:border-white/15 dark:bg-white/10 dark:text-[#e1f4ec]"
        >
          <span
            class="h-3.5 w-3.5 rounded-full border border-white/80 shadow-inner"
            [style.backgroundColor]="activeSwatchHex()"
          ></span>
          <span class="hidden sm:inline">{{ activeLabel() }}</span>
          <svg
            class="h-3.5 w-3.5 opacity-70 transition-transform"
            [class.rotate-180]="isOpen()"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6" />
          </svg>
        </button>

        @if (isOpen()) {
          <div
            role="dialog"
            aria-label="Selector de color de acento"
            class="glass-modal absolute right-0 z-50 mt-2 w-72 p-4 space-y-3"
          >
            <div class="flex items-center justify-between">
              <div>
                <p class="text-xs font-bold text-[#06241b] dark:text-white">{{ 'accent.title' | t }}</p>
                <p class="text-[11px] text-[#355c4d] dark:text-[#9ec5b6]">
                  {{ 'accent.subtitle' | t }}
                </p>
              </div>
              <button
                type="button"
                (click)="reset()"
                class="rounded-lg px-2 py-1 text-[11px] font-semibold text-accent-700 hover:bg-accent-500/10 dark:text-accent-300"
              >
                {{ 'accent.reset' | t }}
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2">
              @for (preset of themeService.presets; track preset.id) {
                <button
                  type="button"
                  (click)="selectPreset(preset.id)"
                  [attr.data-preset]="preset.id"
                  class="flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition-all"
                  [class]="
                    themeService.accent() === preset.id
                      ? 'border-accent-500 bg-accent-500/15 text-[#06241b] shadow-sm dark:border-accent-400 dark:text-white'
                      : 'border-white/60 bg-white/45 text-[#2b5243] hover:bg-white/75 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#cce5da]'
                  "
                >
                  <span
                    class="h-3.5 w-3.5 shrink-0 rounded-full border border-white/80 shadow-sm"
                    [style.backgroundColor]="preset.swatchHex"
                  ></span>
                  <span class="truncate">{{ ('accent.preset.' + preset.id) | t }}</span>
                </button>
              }
            </div>

            <div class="glass-inset flex items-center justify-between gap-2 px-3 py-2">
              <label for="compact-custom-accent" class="text-[11px] font-semibold text-[#163a2e] dark:text-[#cce5da]">
                {{ 'accent.custom' | t }}
              </label>
              <div class="flex items-center gap-2">
                <span class="font-mono text-[11px] text-[#355c4d] dark:text-[#9ec5b6]">
                  {{ themeService.customAccentHex() }}
                </span>
                <input
                  id="compact-custom-accent"
                  type="color"
                  [value]="themeService.customAccentHex()"
                  (input)="onCustomHexInput($event)"
                  class="h-6 w-8 cursor-pointer rounded-md border border-white/60 bg-transparent p-0"
                />
              </div>
            </div>
          </div>
        }
      </div>
    } @else {
      <section class="glass-card p-4 space-y-3.5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-sm font-bold text-[#06241b] dark:text-white">
              {{ 'accent.fullTitle' | t }}
            </h3>
            <p class="mt-0.5 text-xs text-[#355c4d] dark:text-[#9ec5b6]">
              {{ 'accent.fullSubtitle' | t }}
            </p>
          </div>
          <button
            type="button"
            (click)="reset()"
            class="glass-inset shrink-0 px-2.5 py-1 text-[11px] font-semibold text-accent-700 hover:border-accent-500/50 dark:text-accent-300"
          >
            {{ 'accent.reset' | t }}
          </button>
        </div>

        <!-- Grid de presets -->
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          @for (preset of themeService.presets; track preset.id) {
            <button
              type="button"
              (click)="selectPreset(preset.id)"
              [attr.data-preset]="preset.id"
              class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all"
              [class]="
                themeService.accent() === preset.id
                  ? 'border-accent-500 bg-accent-500/15 text-[#06241b] shadow-sm dark:border-accent-400 dark:text-white'
                  : 'border-white/65 bg-white/45 text-[#2b5243] hover:bg-white/70 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#cce5da]'
              "
            >
              <span class="flex items-center gap-2 truncate">
                <span
                  class="h-4 w-4 shrink-0 rounded-full border border-white/80 shadow-sm"
                  [style.backgroundColor]="preset.swatchHex"
                ></span>
                <span class="truncate">{{ ('accent.preset.' + preset.id) | t }}</span>
              </span>
              @if (themeService.accent() === preset.id) {
                <svg class="h-3.5 w-3.5 shrink-0 text-accent-600 dark:text-accent-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              }
            </button>
          }
        </div>

        <!-- Selector HEX personalizado + Vista previa -->
        <div class="glass-inset flex flex-wrap items-center justify-between gap-3 p-3">
          <div class="flex items-center gap-2.5">
            <input
              id="full-custom-accent-picker"
              type="color"
              [value]="themeService.customAccentHex()"
              (input)="onCustomHexInput($event)"
              aria-label="Elegir color personalizado"
              class="h-8 w-10 cursor-pointer rounded-lg border border-white/60 bg-transparent p-0.5"
            />
            <div>
              <label for="full-custom-accent-hex" class="block text-xs font-semibold text-[#06241b] dark:text-white">
                {{ 'accent.customHex' | t }}
              </label>
              <span class="text-[11px] text-[#355c4d] dark:text-[#9ec5b6]">
                {{ 'accent.customHexDesc' | t }}
              </span>
            </div>
          </div>

          <input
            id="full-custom-accent-hex"
            type="text"
            [value]="themeService.customAccentHex()"
            (change)="onCustomHexInput($event)"
            maxlength="7"
            placeholder="#10b981"
            class="glass-input w-24 px-2.5 py-1.5 text-center font-mono text-xs font-semibold uppercase"
          />
        </div>

        <!-- Vista previa en vivo -->
        <div class="flex items-center justify-between rounded-xl border border-accent-500/30 bg-accent-500/10 px-3 py-2 text-xs">
          <span class="font-medium text-[#163a2e] dark:text-[#e1f4ec]">
            {{ 'accent.activePreview' | t }} <strong class="text-accent-700 dark:text-accent-300">{{ activeLabel() }}</strong>
          </span>
          <span class="rounded-lg bg-accent-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
            {{ 'accent.previewBtn' | t }}
          </span>
        </div>
      </section>
    }
  `,
})
export class AccentPickerComponent {
  readonly mode = input<'compact' | 'full'>('compact');
  readonly themeService = inject(ThemeService);
  private readonly i18n = inject(I18nService);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  readonly isOpen = signal(false);

  readonly activeSwatchHex = computed(() => {
    const active = this.themeService.accent();
    if (active === 'custom') {
      return this.themeService.customAccentHex();
    }
    return (
      this.themeService.presets.find((p) => p.id === active)?.swatchHex ?? '#10b981'
    );
  });

  readonly activeLabel = computed(() => {
    this.i18n.lang();
    const active = this.themeService.accent();
    if (active === 'custom') {
      return `${this.i18n.t('accent.custom')} (${this.themeService.customAccentHex()})`;
    }
    return this.i18n.t(`accent.preset.${active}`);
  });

  toggleOpen(): void {
    this.isOpen.update((open) => !open);
  }

  selectPreset(presetId: Exclude<AccentPresetId, 'custom'>): void {
    this.themeService.setAccent(presetId);
    if (this.mode() === 'compact') {
      this.isOpen.set(false);
    }
  }

  onCustomHexInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.themeService.setCustomAccent(value);
  }

  reset(): void {
    this.themeService.resetAccent();
    if (this.mode() === 'compact') {
      this.isOpen.set(false);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.mode() === 'compact' && this.isOpen()) {
      const target = event.target as Node | null;
      if (target && !this.elementRef.nativeElement.contains(target)) {
        this.isOpen.set(false);
      }
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) {
      this.isOpen.set(false);
    }
  }
}
