import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FinanceService } from '../../features/finance/services/finance.service';

export const onboardingGuard: CanActivateFn = async () => {
  const financeService = inject(FinanceService);
  const router = inject(Router);

  await firstValueFrom(financeService.ensureSummaryLoaded());

  if (financeService.summaryLoaded() && !financeService.onboardingCompleted()) {
    return router.createUrlTree(['/app/onboarding']);
  }

  return true;
};
