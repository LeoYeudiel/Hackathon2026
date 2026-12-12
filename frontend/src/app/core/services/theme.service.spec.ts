import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthSessionStore } from './auth-session.store';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;
  let httpMock: HttpTestingController;
  let sessionStore: AuthSessionStore;

  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-accent');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    sessionStore = TestBed.inject(AuthSessionStore);
    service = TestBed.inject(ThemeService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-accent');
  });

  it('should toggle between light and dark mode and update html class', () => {
    service.setTheme('light');
    expect(service.isDark()).toBeFalse();
    expect(document.documentElement.classList.contains('dark')).toBeFalse();

    service.toggleTheme();
    expect(service.isDark()).toBeTrue();
    expect(document.documentElement.classList.contains('dark')).toBeTrue();

    service.toggleTheme();
    expect(service.isDark()).toBeFalse();
    expect(document.documentElement.classList.contains('dark')).toBeFalse();
  });

  it('should switch accent presets, apply custom hex, reset, and persist when authenticated via Cognito', () => {
    service.setAccent('blue');
    expect(service.accent()).toBe('blue');
    expect(document.documentElement.getAttribute('data-accent')).toBe('blue');

    service.setCustomAccent('#8b5cf6');
    expect(service.accent()).toBe('custom');
    expect(service.customAccentHex()).toBe('#8b5cf6');
    expect(document.documentElement.getAttribute('data-accent')).toBe('custom');
    expect(document.documentElement.style.getPropertyValue('--accent-500')).toBeTruthy();

    sessionStore.authMode.set('cognito');
    service.resetAccent();
    expect(service.accent()).toBe('emerald');
    expect(document.documentElement.getAttribute('data-accent')).toBe('emerald');

    const req = httpMock.expectOne(`${environment.apiUrl}/users/me/preferences`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.accentTheme).toBe('emerald');
    req.flush({});
  });
});
