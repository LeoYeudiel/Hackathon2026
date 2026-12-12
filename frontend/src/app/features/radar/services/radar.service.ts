import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DataSourceType,
  FindingRemediationStatus,
  RadarAnalysisResponse,
  RadarStatusResponse,
  SourceUploadSummary,
} from '../models/radar.model';

const STATUS_STORAGE_PREFIX = 'radar_finding_statuses_';

@Injectable({ providedIn: 'root' })
export class RadarService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/radar`;

  readonly status = signal<RadarStatusResponse | null>(null);
  readonly analysis = signal<RadarAnalysisResponse | null>(null);
  readonly isAnalyzing = signal(false);
  readonly uploadingSource = signal<DataSourceType | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly findingStatuses = signal<Record<number, FindingRemediationStatus>>({});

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

  fetchLatestAnalysis(): Observable<RadarAnalysisResponse> {
    return this.http.get<RadarAnalysisResponse>(`${this.baseUrl}/analysis/latest`).pipe(
      tap((res) => this.applyAnalysis(res)),
    );
  }

  uploadSource(sourceType: DataSourceType, file: File): Observable<SourceUploadSummary> {
    const formData = new FormData();
    formData.append('file', file);

    this.errorMessage.set(null);
    this.uploadingSource.set(sourceType);

    return this.http
      .post<SourceUploadSummary>(`${this.baseUrl}/sources/${sourceType}`, formData)
      .pipe(
        tap(() => {
          this.fetchStatus().subscribe({ error: () => undefined });
        }),
        finalize(() => this.uploadingSource.set(null)),
      );
  }

  loadDemoAndAnalyze(): Observable<RadarAnalysisResponse> {
    this.errorMessage.set(null);
    this.isAnalyzing.set(true);
    return this.http.post<RadarAnalysisResponse>(`${this.baseUrl}/demo/load`, {}).pipe(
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
    if (analysisId) {
      this.saveStatuses(analysisId, updated);
    }
  }

  private applyAnalysis(res: RadarAnalysisResponse): void {
    this.analysis.set(res);
    this.findingStatuses.set(this.loadStatuses(res.analysisId));
  }

  private loadStatuses(analysisId: string): Record<number, FindingRemediationStatus> {
    try {
      const raw = window.localStorage?.getItem(`${STATUS_STORAGE_PREFIX}${analysisId}`);
      if (!raw) {
        return {};
      }
      return JSON.parse(raw) as Record<number, FindingRemediationStatus>;
    } catch {
      return {};
    }
  }

  private saveStatuses(
    analysisId: string,
    statuses: Record<number, FindingRemediationStatus>,
  ): void {
    try {
      window.localStorage?.setItem(
        `${STATUS_STORAGE_PREFIX}${analysisId}`,
        JSON.stringify(statuses),
      );
    } catch {
      // Ignora errores de almacenamiento restringido
    }
  }
}
