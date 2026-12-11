import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { S3StorageService } from './s3-storage.service';

describe('S3StorageService', () => {
  let service: S3StorageService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}${environment.storage.basePath}`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(S3StorageService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should validate allowed image, video and document files', () => {
    const img = new File(['abc'], 'foto.png', { type: 'image/png' });
    const video = new File(['abc'], 'clip.mp4', { type: 'video/mp4' });
    const invalid = new File(['abc'], 'virus.exe', { type: 'application/x-msdownload' });

    expect(service.validateFile(img)).toEqual({
      valid: true,
      mediaType: 'image',
      folder: 'images',
    });
    expect(service.validateFile(video)).toEqual({
      valid: true,
      mediaType: 'video',
      folder: 'videos',
    });
    expect(service.validateFile(invalid).valid).toBeFalse();
  });

  it('should list, get presigned URL and delete files', () => {
    service.listFiles('images/').subscribe((files) => {
      expect(files.length).toBe(1);
      expect(files[0].fileName).toBe('foto.png');
    });

    const listReq = httpMock.expectOne(`${baseUrl}/files?prefix=images/`);
    expect(listReq.request.method).toBe('GET');
    listReq.flush([
      {
        key: 'images/u1/foto.png',
        fileName: 'foto.png',
        contentType: 'image/png',
        size: 100,
        folder: 'images',
        url: 'https://s3.amazonaws.com/signed',
        lastModified: '2026-12-09T20:00:00Z',
      },
    ]);

    service.getPresignedUrl('images/u1/foto.png').subscribe((res) => {
      expect(res.url).toContain('signed');
    });

    const presignReq = httpMock.expectOne(`${baseUrl}/presigned-url?key=images%2Fu1%2Ffoto.png`);
    expect(presignReq.request.method).toBe('GET');
    presignReq.flush({ key: 'images/u1/foto.png', url: 'https://s3.amazonaws.com/signed', expiresInSeconds: 900 });

    service.deleteFile('images/u1/foto.png').subscribe();
    const delReq = httpMock.expectOne(`${baseUrl}/files?key=images%2Fu1%2Ffoto.png`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null);
  });

  it('should upload file via multipart POST', () => {
    const file = new File(['hello'], 'doc.pdf', { type: 'application/pdf' });
    let completed = false;

    service.uploadFile(file, 'files').subscribe((event) => {
      if (event.done) {
        completed = true;
        expect(event.file?.fileName).toBe('doc.pdf');
      }
    });

    const req = httpMock.expectOne(`${baseUrl}/upload?folder=files`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBeTrue();
    req.flush({
      key: 'files/u1/doc.pdf',
      fileName: 'doc.pdf',
      contentType: 'application/pdf',
      size: 5,
      folder: 'files',
      url: 'https://s3.amazonaws.com/doc.pdf',
      lastModified: '2026-12-09T20:00:00Z',
    });

    expect(completed).toBeTrue();
  });
});
