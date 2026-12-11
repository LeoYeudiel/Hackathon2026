import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DataSourceType,
  RadarAnalysisResponse,
  RadarStatusResponse,
  SourceUploadSummary,
} from '../models/radar.model';

@Injectable({ providedIn: 'root' })
export class RadarService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/radar`;

  readonly status = signal<RadarStatusResponse | null>(null);
  readonly analysis = signal<RadarAnalysisResponse | null>(null);
  readonly isAnalyzing = signal(false);
  readonly uploadingSource = signal<DataSourceType | null>(null);
  readonly errorMessage = signal<string | null>(null);

  fetchStatus(): Observable<RadarStatusResponse> {
    return this.http.get<RadarStatusResponse>(`${this.baseUrl}/status`).pipe(
      tap((res) => this.status.set(res)),
    );
  }

  fetchLatestAnalysis(): Observable<RadarAnalysisResponse> {
    return this.http.get<RadarAnalysisResponse>(`${this.baseUrl}/analysis/latest`).pipe(
      tap((res) => this.analysis.set(res)),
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
        this.analysis.set(res);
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
        this.analysis.set(res);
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
}
