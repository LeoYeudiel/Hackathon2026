import { TestBed } from '@angular/core/testing';
import { FinanceService } from './finance.service';

describe('FinanceService', () => {
  let service: FinanceService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(FinanceService);
  });

  it('should initialize with at least 10 monthly stats and 10 expenses', () => {
    expect(service.monthlyStats().length).toBeGreaterThanOrEqual(10);
    expect(service.expenses().length).toBeGreaterThanOrEqual(10);
  });

  it('should adjust budget when adding an expense and adding manual income', () => {
    const initialBudget = service.currentBudget();

    service.addExpense('Prueba gasto', 'Servicios', 1000);
    expect(service.currentBudget()).toBe(initialBudget - 1000);

    service.addManualIncome('Ingreso extra', 2500);
    expect(service.currentBudget()).toBe(initialBudget + 1500);
  });

  it('should save scheduled income configuration', () => {
    service.saveScheduledIncome({
      enabled: true,
      amount: 45000,
      frequency: 'Mensual',
      nextDepositDay: 1,
      source: 'Consultoría fija',
    });

    expect(service.scheduledIncome().amount).toBe(45000);
    expect(service.scheduledIncome().frequency).toBe('Mensual');
  });
});
