import {
  HttpClient,
  HttpEvent,
  HttpEventType,
  HttpHeaders,
  HttpParams,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { filter, map, Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  FileValidationResult,
  PresignedUploadRequest,
  PresignedUploadResponse,
  PresignedUrlResponse,
  StorageFileItem,
  StorageFolder,
  StorageMediaType,
  UploadProgressEvent,
} from '../models/storage.models';

@Injectable({ providedIn: 'root' })
export class S3StorageService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}${environment.storage.basePath}`;

  validateFile(file: File): FileValidationResult {
    const maxBytes = environment.storage.maxFileSizeMb * 1024 * 1024;
    if (file.size === 0) {
      return { valid: false, error: 'El archivo seleccionado está vacío.' };
    }
    if (file.size > maxBytes) {
      return {
        valid: false,
        error: `El archivo excede el tamaño máximo permitido (${environment.storage.maxFileSizeMb} MB).`,
      };
    }

    const type = file.type;
    const accepted = environment.storage.acceptedTypes;

    if (accepted.image.includes(type) || type.startsWith('image/')) {
      return { valid: true, mediaType: 'image', folder: 'images' };
    }
    if (accepted.video.includes(type) || type.startsWith('video/')) {
      return { valid: true, mediaType: 'video', folder: 'videos' };
    }
    if (accepted.file.includes(type) || type === '' || type === 'application/octet-stream') {
      return { valid: true, mediaType: 'file', folder: 'files' };
    }

    return {
      valid: false,
      error: `Tipo de archivo no permitido (${type}).`,
    };
  }

  /**
   * Sube el archivo usando URL prefirmada (si usePresignedUpload = true) o multipart directo al backend.
   */
  upload(file: File, folder?: StorageFolder): Observable<UploadProgressEvent> {
    if (environment.storage.usePresignedUpload) {
      return this.uploadViaPresignedUrl(file, folder);
    }
    return this.uploadFile(file, folder);
  }

  uploadFile(file: File, folder?: StorageFolder): Observable<UploadProgressEvent> {
    const formData = new FormData();
    formData.append('file', file);

    let params = new HttpParams();
    if (folder) {
      params = params.set('folder', folder);
    }

    return this.http
      .post<StorageFileItem>(`${this.baseUrl}/upload`, formData, {
        params,
        reportProgress: true,
        observe: 'events',
      })
      .pipe(
        filter(
          (event) =>
            event.type === HttpEventType.UploadProgress ||
            event.type === HttpEventType.Response,
        ),
        map((event: HttpEvent<StorageFileItem>) => {
          if (event.type === HttpEventType.UploadProgress) {
            const total = event.total && event.total > 0 ? event.total : file.size;
            const progress = total > 0 ? Math.round((event.loaded / total) * 100) : 0;
            return { progress, done: false };
          }
          return {
            progress: 100,
            done: true,
            file: event.type === HttpEventType.Response ? (event.body ?? undefined) : undefined,
          };
        }),
      );
  }

  uploadViaPresignedUrl(file: File, folder?: StorageFolder): Observable<UploadProgressEvent> {
    const contentType = file.type || 'application/octet-stream';
    const targetFolder: StorageFolder = folder ?? this.resolveFolder(contentType);

    const payload: PresignedUploadRequest = {
      fileName: file.name,
      contentType,
      folder: targetFolder,
    };

    return this.http
      .post<PresignedUploadResponse>(`${this.baseUrl}/presigned-upload`, payload)
      .pipe(
        switchMap((presigned) =>
          this.http
            .put(presigned.uploadUrl, file, {
              headers: new HttpHeaders({ 'Content-Type': contentType }),
              reportProgress: true,
              observe: 'events',
            })
            .pipe(
              filter(
                (event) =>
                  event.type === HttpEventType.UploadProgress ||
                  event.type === HttpEventType.Response,
              ),
              map((event) => {
                if (event.type === HttpEventType.UploadProgress) {
                  const total = event.total && event.total > 0 ? event.total : file.size;
                  const progress = total > 0 ? Math.round((event.loaded / total) * 100) : 0;
                  return { progress, done: false };
                }
                return {
                  progress: 100,
                  done: true,
                  file: {
                    key: presigned.key,
                    fileName: file.name,
                    contentType,
                    size: file.size,
                    folder: targetFolder,
                    url: presigned.downloadUrl,
                    lastModified: new Date().toISOString(),
                  },
                };
              }),
            ),
        ),
      );
  }

  listFiles(prefix?: string): Observable<StorageFileItem[]> {
    let params = new HttpParams();
    if (prefix) {
      params = params.set('prefix', prefix);
    }
    return this.http.get<StorageFileItem[]>(`${this.baseUrl}/files`, { params });
  }

  getPresignedUrl(key: string): Observable<PresignedUrlResponse> {
    const params = new HttpParams().set('key', key);
    return this.http.get<PresignedUrlResponse>(`${this.baseUrl}/presigned-url`, { params });
  }

  downloadFile(key: string): Observable<Blob> {
    const params = new HttpParams().set('key', key);
    return this.http.get(`${this.baseUrl}/download`, {
      params,
      responseType: 'blob',
    });
  }

  deleteFile(key: string): Observable<void> {
    const params = new HttpParams().set('key', key);
    return this.http.delete<void>(`${this.baseUrl}/files`, { params });
  }

  resolveMediaType(contentType: string | null | undefined): StorageMediaType {
    if (contentType?.startsWith('image/')) {
      return 'image';
    }
    if (contentType?.startsWith('video/')) {
      return 'video';
    }
    return 'file';
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private resolveFolder(contentType: string): StorageFolder {
    if (contentType.startsWith('image/')) {
      return 'images';
    }
    if (contentType.startsWith('video/')) {
      return 'videos';
    }
    return 'files';
  }
}
