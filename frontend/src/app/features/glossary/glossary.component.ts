import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import {
  getGlossaryEntries,
  GlossaryCategory,
  GlossaryEntry,
  GlossarySeverity,
} from './glossary.data';

interface CategoryTab {
  id: GlossaryCategory;
  labelKey: string;
}

@Component({
  selector: 'app-glossary',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './glossary.component.html',
})
export class GlossaryComponent {
  readonly i18n = inject(I18nService);
  readonly entries = computed(() => getGlossaryEntries(this.i18n.lang()));

  readonly tabs: CategoryTab[] = [
    { id: 'ALL', labelKey: 'glossary.tabAll' },
    { id: 'LEAKS', labelKey: 'glossary.tabLeaks' },
    { id: 'CSV_COLUMNS', labelKey: 'glossary.tabColumns' },
    { id: 'FINOPS_CONCEPTS', labelKey: 'glossary.tabConcepts' },
  ];

  readonly selectedCategory = signal<GlossaryCategory>('ALL');
  readonly searchQuery = signal('');
  readonly expandedIds = signal<Set<string>>(new Set(['leak-ec2', 'leak-nat', 'leak-bedrock']));
  readonly copiedId = signal<string | null>(null);

  readonly categoryCounts = computed<Record<GlossaryCategory, number>>(() => {
    const list = this.entries();
    return {
      ALL: list.length,
      LEAKS: list.filter((e) => e.category === 'LEAKS').length,
      CSV_COLUMNS: list.filter((e) => e.category === 'CSV_COLUMNS').length,
      FINOPS_CONCEPTS: list.filter((e) => e.category === 'FINOPS_CONCEPTS').length,
    };
  });

  readonly filteredEntries = computed<GlossaryEntry[]>(() => {
    const category = this.selectedCategory();
    const query = this.searchQuery().trim().toLowerCase();

    return this.entries().filter((entry) => {
      const matchesCat = category === 'ALL' || entry.category === category;
      if (!matchesCat) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = [
        entry.badge,
        entry.title,
        entry.subtitle,
        entry.description,
        entry.triggerRule ?? '',
        entry.wasteFormula ?? '',
        ...entry.rootCauses,
        ...entry.remediationSteps,
        ...(entry.relatedColumns ?? []),
        ...entry.keywords,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  });

  selectCategory(cat: GlossaryCategory): void {
    this.selectedCategory.set(cat);
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  isExpanded(id: string): boolean {
    return this.expandedIds().has(id);
  }

  toggleExpand(id: string): void {
    const next = new Set(this.expandedIds());
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    this.expandedIds.set(next);
  }

  expandAllFiltered(): void {
    const next = new Set(this.expandedIds());
    for (const item of this.filteredEntries()) {
      next.add(item.id);
    }
    this.expandedIds.set(next);
  }

  collapseAll(): void {
    this.expandedIds.set(new Set());
  }

  copyCliCommand(id: string, command: string): void {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(command).then(() => {
        this.markCopied(id);
      }).catch(() => {
        this.markCopied(id);
      });
      return;
    }
    this.markCopied(id);
  }

  private markCopied(id: string): void {
    this.copiedId.set(id);
    setTimeout(() => {
      if (this.copiedId() === id) {
        this.copiedId.set(null);
      }
    }, 2000);
  }

  severityClass(severity?: GlossarySeverity): string {
    switch (severity) {
      case 'Crítica':
        return 'border-rose-400/50 bg-rose-500/15 text-rose-800 dark:border-rose-500/35 dark:text-rose-200';
      case 'Alta':
        return 'border-amber-400/50 bg-amber-500/15 text-amber-800 dark:border-amber-500/35 dark:text-amber-200';
      case 'Media':
        return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-900 dark:border-emerald-400/30 dark:text-emerald-200';
      default:
        return 'border-white/50 bg-white/50 text-[#2b5243] dark:border-white/15 dark:bg-white/10 dark:text-[#b2d4c6]';
    }
  }
}
