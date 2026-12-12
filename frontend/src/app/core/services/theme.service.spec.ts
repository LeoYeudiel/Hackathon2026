import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    localStorage.removeItem('theme');
    localStorage.removeItem('accent_theme');
    localStorage.removeItem('accent_custom_hex');
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-accent');
    TestBed.configureTestingModule({});
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    localStorage.removeItem('theme');
    localStorage.removeItem('accent_theme');
    localStorage.removeItem('accent_custom_hex');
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
    expect(localStorage.getItem('theme')).toBe('dark');

    service.toggleTheme();
    expect(service.isDark()).toBeFalse();
    expect(document.documentElement.classList.contains('dark')).toBeFalse();
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('should switch accent presets, apply custom hex, and reset to emerald', () => {
    service.setAccent('blue');
    expect(service.accent()).toBe('blue');
    expect(document.documentElement.getAttribute('data-accent')).toBe('blue');
    expect(localStorage.getItem('accent_theme')).toBe('blue');

    service.setCustomAccent('#8b5cf6');
    expect(service.accent()).toBe('custom');
    expect(service.customAccentHex()).toBe('#8b5cf6');
    expect(document.documentElement.getAttribute('data-accent')).toBe('custom');
    expect(document.documentElement.style.getPropertyValue('--accent-500')).toBeTruthy();

    service.resetAccent();
    expect(service.accent()).toBe('emerald');
    expect(document.documentElement.getAttribute('data-accent')).toBe('emerald');
    expect(document.documentElement.style.getPropertyValue('--accent-500')).toBe('');
  });
});
