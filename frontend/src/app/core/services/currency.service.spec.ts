import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CurrencyService } from './currency.service';

describe('CurrencyService', () => {
  let service: CurrencyService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CurrencyService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should load exchange rates and convert USD to EUR and MXN', () => {
    service.refreshRates();
    const req = httpMock.expectOne(`${environment.apiUrl}/public/exchange-rates`);
    req.flush({
      base: 'USD',
      rates: { USD: 1, EUR: 0.9, MXN: 20.0 },
      live: true,
      source: 'Frankfurter ECB',
      rateDate: '2026-12-13',
      fetchedAt: '2026-12-13T17:00:00Z',
    });

    expect(service.isLiveRate()).toBeTrue();

    service.setCurrency('MXN', false);
    expect(service.convertFromUsd(100)).toBe(2000);
    expect(service.convertToUsd(2000)).toBe(100);

    service.setCurrency('EUR', false);
    expect(service.convertFromUsd(100)).toBe(90);
  });
});
