import { TestBed } from '@angular/core/testing';
import { I18nService } from './i18n.service';

describe('I18nService', () => {
  let service: I18nService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(I18nService);
  });

  it('should translate keys between Spanish and English and interpolate parameters', () => {
    expect(service.lang()).toBe('es');
    expect(service.t('nav.radar')).toBe('Radar de Fugas');

    service.setLanguage('en', false);
    expect(service.lang()).toBe('en');
    expect(service.t('nav.radar')).toBe('Leak Radar');
    expect(service.t('radar.runAnalysis', { loaded: 2, total: 5 })).toBe('Run analysis (2/5)');
  });
});
