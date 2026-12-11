import { Component, inject } from '@angular/core';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  template: `
    <div class="inline-flex items-center gap-2 rounded-full border border-white/65 bg-white/50 px-2.5 py-1 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/10">
      <!-- Ícono sol (modo claro) -->
      <svg
        class="h-3.5 w-3.5 transition-colors"
        [class]="themeService.isDark() ? 'text-emerald-400/50' : 'text-emerald-700'"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="m6.34 17.66-1.41 1.41" />
        <path d="m19.07 4.93-1.41 1.41" />
      </svg>

      <!-- Switch accesible -->
      <button
        type="button"
        role="switch"
        (click)="themeService.toggleTheme()"
        [attr.aria-checked]="themeService.isDark()"
        [attr.aria-label]="themeService.isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
        class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        [class]="
          themeService.isDark()
            ? 'border-emerald-300/40 bg-emerald-500/80'
            : 'border-white/70 bg-emerald-900/15'
        "
      >
        <span
          class="inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200"
          [class]="themeService.isDark() ? 'translate-x-6' : 'translate-x-1'"
        ></span>
      </button>

      <!-- Ícono luna (modo oscuro) -->
      <svg
        class="h-3.5 w-3.5 transition-colors"
        [class]="themeService.isDark() ? 'text-emerald-300' : 'text-[#4e7364]'"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    </div>
  `,
})
export class ThemeToggleComponent {
  readonly themeService = inject(ThemeService);
}
