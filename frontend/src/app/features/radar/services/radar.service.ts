import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthSessionStore } from '../../../core/services/auth-session.store';
import { AppLanguage } from '../../../core/i18n/translations';
import { I18nService } from '../../../core/services/i18n.service';
import {
  DataSourceType,
  FindingRemediationStatus,
  RadarAnalysisResponse,
  RadarStatusResponse,
  SourceUploadSummary,
} from '../models/radar.model';

@Injectable({ providedIn: 'root' })
export class RadarService {
  private readonly http = inject(HttpClient);
  private readonly sessionStore = inject(AuthSessionStore);
  private readonly i18n = inject(I18nService);
  private readonly baseUrl = `${environment.apiUrl}/radar`;
  private lastSessionUserId: string | null = this.sessionStore.currentUser()?.id ?? null;
  private lastLang: AppLanguage = this.i18n.lang();

  readonly status = signal<RadarStatusResponse | null>(null);
  readonly analysis = signal<RadarAnalysisResponse | null>(null);
  readonly isAnalyzing = signal(false);
  readonly uploadingSource = signal<DataSourceType | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly findingStatuses = signal<Record<number, FindingRemediationStatus>>({});

  constructor() {
    effect(() => {
      const activeUserId = this.sessionStore.currentUser()?.id ?? null;
      if (activeUserId !== this.lastSessionUserId) {
        this.lastSessionUserId = activeUserId;
        this.resetState();
      }
    });
    effect(() => {
      const nextLang = this.i18n.lang();
      if (nextLang !== this.lastLang) {
        this.lastLang = nextLang;
        if (this.analysis() !== null && !this.isAnalyzing()) {
          this.fetchLatestAnalysis(nextLang).subscribe({ error: () => undefined });
        }
      }
    });
  }

  resetState(): void {
    this.status.set(null);
    this.analysis.set(null);
    this.isAnalyzing.set(false);
    this.uploadingSource.set(null);
    this.errorMessage.set(null);
    this.findingStatuses.set({});
  }

  readonly resolvedFindingsCount = computed(() => {
    const findings = this.analysis()?.topFindings ?? [];
    const map = this.findingStatuses();
    return findings.filter((f) => map[f.rank] === 'RESUELTO').length;
  });

  readonly resolvedSavingsUsd = computed(() => {
    const findings = this.analysis()?.topFindings ?? [];
    const map = this.findingStatuses();
    return findings.reduce(
      (sum, f) => (map[f.rank] === 'RESUELTO' ? sum + f.financialImpactUsd : sum),
      0,
    );
  });

  readonly resolvedAnnualizedSavingsUsd = computed(() => {
    const findings = this.analysis()?.topFindings ?? [];
    const map = this.findingStatuses();
    return findings.reduce(
      (sum, f) => (map[f.rank] === 'RESUELTO' ? sum + f.annualizedSavingsUsd : sum),
      0,
    );
  });

  fetchStatus(): Observable<RadarStatusResponse> {
    return this.http.get<RadarStatusResponse>(`${this.baseUrl}/status`).pipe(
      tap((res) => this.status.set(res)),
    );
  }

  fetchLatestAnalysis(lang?: AppLanguage): Observable<RadarAnalysisResponse> {
    const activeLang = lang ?? this.i18n.lang();
    return this.http
      .get<RadarAnalysisResponse>(`${this.baseUrl}/analysis/latest`, {
        params: { lang: activeLang },
      })
      .pipe(tap((res) => this.applyAnalysis(res)));
  }

  uploadSource(sourceType: DataSourceType, file: File): Observable<SourceUploadSummary> {
    const formData = new FormData();
    formData.append('file', file);

    this.errorMessage.set(null);
    this.uploadingSource.set(sourceType);

    return this.http
      .post<SourceUploadSummary>(`${this.baseUrl}/sources/${sourceType}`, formData)
      .pipe(
        tap((uploadedSummary) => {
          this.status.update((current) => {
            if (!current) {
              return current;
            }
            const exists = current.sources.some((s) => s.sourceType === uploadedSummary.sourceType);
            const nextSources = exists
              ? current.sources.map((s) =>
                  s.sourceType === uploadedSummary.sourceType ? uploadedSummary : s,
                )
              : [...current.sources, uploadedSummary];
            const loadedCount = nextSources.filter((s) => s.recordCount > 0).length;
            return {
              ...current,
              sources: nextSources,
              readyToAnalyze: loadedCount >= 2,
            };
          });
          this.fetchStatus().subscribe({ error: () => undefined });
        }),
        finalize(() => this.uploadingSource.set(null)),
      );
  }

  loadDemoAndAnalyze(selectedSources?: DataSourceType[]): Observable<RadarAnalysisResponse> {
    this.errorMessage.set(null);
    this.isAnalyzing.set(true);
    const body =
      selectedSources && selectedSources.length >= 2 ? { sources: selectedSources } : {};
    return this.http.post<RadarAnalysisResponse>(`${this.baseUrl}/demo/load`, body).pipe(
      tap((res) => {
        this.applyAnalysis(res);
        this.status.set({
          awsStatus: res.awsStatus,
          sources: res.sources,
          readyToAnalyze: true,
          hasLatestAnalysis: true,
        });
      }),
      finalize(() => this.isAnalyzing.set(false)),
    );
  }

  analyze(): Observable<RadarAnalysisResponse> {
    this.errorMessage.set(null);
    this.isAnalyzing.set(true);
    return this.http.post<RadarAnalysisResponse>(`${this.baseUrl}/analyze`, {}).pipe(
      tap((res) => {
        this.applyAnalysis(res);
        this.status.set({
          awsStatus: res.awsStatus,
          sources: res.sources,
          readyToAnalyze: true,
          hasLatestAnalysis: true,
        });
      }),
      finalize(() => this.isAnalyzing.set(false)),
    );
  }

  downloadSampleFile(sourceType: DataSourceType): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/demo/download/${sourceType}`, {
      responseType: 'blob',
    });
  }

  getFindingStatus(rank: number): FindingRemediationStatus {
    return this.findingStatuses()[rank] ?? 'PENDIENTE';
  }

  setFindingStatus(rank: number, nextStatus: FindingRemediationStatus): void {
    const updated = {
      ...this.findingStatuses(),
      [rank]: nextStatus,
    };
    this.findingStatuses.set(updated);

    const analysisId = this.analysis()?.analysisId;
    if (!analysisId) {
      return;
    }

    this.http
      .patch<Record<string, FindingRemediationStatus>>(
        `${this.baseUrl}/analysis/${analysisId}/findings/${rank}/status`,
        { status: nextStatus },
      )
      .subscribe({
        next: (serverMap) => {
          if (serverMap) {
            this.findingStatuses.set(this.normalizeStatusMap(serverMap));
          }
        },
        error: () => undefined,
      });
  }

  private applyAnalysis(res: RadarAnalysisResponse): void {
    const sameAnalysis = this.analysis()?.analysisId === res.analysisId;
    this.analysis.set(res);
    if (!sameAnalysis) {
      this.findingStatuses.set({});
      if (res.analysisId) {
        this.fetchFindingStatuses(res.analysisId);
      }
    }
  }

  private fetchFindingStatuses(analysisId: string): void {
    this.http
      .get<Record<string, FindingRemediationStatus>>(
        `${this.baseUrl}/analysis/${analysisId}/findings/status`,
      )
      .subscribe({
        next: (serverMap) => {
          if (serverMap) {
            this.findingStatuses.set(this.normalizeStatusMap(serverMap));
          }
        },
        error: () => undefined,
      });
  }

  private normalizeStatusMap(
    raw: Record<string, FindingRemediationStatus>,
  ): Record<number, FindingRemediationStatus> {
    const normalized: Record<number, FindingRemediationStatus> = {};
    for (const [key, value] of Object.entries(raw)) {
      const rank = Number(key);
      if (!Number.isNaN(rank)) {
        normalized[rank] = value;
      }
    }
    return normalized;
  }
}
