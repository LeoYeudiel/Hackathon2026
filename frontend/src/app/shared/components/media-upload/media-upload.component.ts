import { Component, inject, input, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { StorageFileItem, StorageFolder } from '../../../core/models/storage.models';
import { S3StorageService } from '../../../core/services/s3-storage.service';

@Component({
  selector: 'app-media-upload',
  standalone: true,
  template: `
    <div class="space-y-3">
      <label
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
        class="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center backdrop-blur-md transition-all"
        [class]="
          isDragging()
            ? 'border-emerald-500 bg-emerald-100/50 dark:border-emerald-400 dark:bg-emerald-950/45'
            : 'border-white/70 bg-white/40 hover:border-emerald-500/70 hover:bg-white/55 dark:border-white/20 dark:bg-white/[0.06] dark:hover:border-emerald-400/60 dark:hover:bg-white/[0.1]'
        "
      >
        <input
          type="file"
          [accept]="accept()"
          [disabled]="isUploading()"
          (change)="onFileSelected($event)"
          class="hidden"
        />

        <div class="flex h-11 w-11 items-center justify-center rounded-xl border border-white/60 bg-emerald-500/15 text-emerald-700 backdrop-blur-sm dark:border-emerald-400/20 dark:bg-emerald-400/15 dark:text-emerald-300">
          <svg
            class="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>

        <p class="mt-3 text-sm font-semibold text-[#06241b] dark:text-[#f0fdf7]">
          {{ label() }}
        </p>
        <p class="mt-1 text-xs text-[#3e6456] dark:text-[#9ec5b6]">
          Arrastra y suelta aquí o haz clic para seleccionar (imágenes, videos o documentos)
        </p>
      </label>

      @if (isUploading()) {
        <div class="glass-inset space-y-1.5 p-3">
          <div class="flex items-center justify-between text-xs font-medium text-[#06241b] dark:text-[#e6f2ec]">
            <span class="truncate pr-2">{{ selectedFileName() }}</span>
            <span class="text-emerald-700 dark:text-emerald-400">{{ progress() }}%</span>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-emerald-950/10 dark:bg-white/10">
            <div
              class="h-full rounded-full bg-emerald-600 transition-all duration-200 dark:bg-emerald-500"
              [style.width.%]="progress()"
            ></div>
          </div>
        </div>
      }

      @if (errorMessage(); as error) {
        <div
          role="alert"
          class="rounded-xl border border-rose-300/70 bg-rose-50/75 px-3.5 py-2.5 text-xs font-medium text-rose-800 backdrop-blur-md dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {{ error }}
        </div>
      }
    </div>
  `,
})
export class MediaUploadComponent {
  private readonly storageService = inject(S3StorageService);

  readonly accept = input<string>('image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip');
  readonly folder = input<StorageFolder | undefined>(undefined);
  readonly label = input<string>('Subir imagen, video o archivo a Amazon S3');

  readonly uploaded = output<StorageFileItem>();
  readonly uploadError = output<string>();

  readonly isDragging = signal(false);
  readonly isUploading = signal(false);
  readonly progress = signal(0);
  readonly selectedFileName = signal('');
  readonly errorMessage = signal<string | null>(null);

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.item(0);
    if (file) {
      this.processFile(file);
    }
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.item(0);
    if (file) {
      this.processFile(file);
      inputEl.value = '';
    }
  }

  private processFile(file: File): void {
    this.errorMessage.set(null);
    const validation = this.storageService.validateFile(file);
    if (!validation.valid) {
      const msg = validation.error ?? 'Archivo inválido.';
      this.errorMessage.set(msg);
      this.uploadError.emit(msg);
      return;
    }

    const targetFolder = this.folder() ?? validation.folder;
    this.selectedFileName.set(file.name);
    this.progress.set(0);
    this.isUploading.set(true);

    this.storageService
      .upload(file, targetFolder)
      .pipe(finalize(() => this.isUploading.set(false)))
      .subscribe({
        next: (event) => {
          this.progress.set(event.progress);
          if (event.done && event.file) {
            this.uploaded.emit(event.file);
          }
        },
        error: () => {
          const msg = 'No se pudo subir el archivo. Verifica la conexión con el backend.';
          this.errorMessage.set(msg);
          this.uploadError.emit(msg);
        },
      });
  }
}
