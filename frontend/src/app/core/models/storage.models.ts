export type StorageMediaType = 'image' | 'video' | 'file';

export type StorageFolder = 'images' | 'videos' | 'files';

export interface StorageFileItem {
  key: string;
  fileName: string;
  contentType: string | null;
  size: number;
  folder: string;
  url: string;
  lastModified: string;
}

export interface PresignedUploadRequest {
  fileName: string;
  contentType: string;
  folder?: StorageFolder;
}

export interface PresignedUploadResponse {
  key: string;
  uploadUrl: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

export interface PresignedUrlResponse {
  key: string;
  url: string;
  expiresInSeconds: number;
}

export interface UploadProgressEvent {
  progress: number;
  done: boolean;
  file?: StorageFileItem;
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  mediaType?: StorageMediaType;
  folder?: StorageFolder;
}
