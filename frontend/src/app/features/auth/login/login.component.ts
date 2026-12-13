import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthActionResult } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { FinanceService } from '../../finance/services/finance.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly financeService = inject(FinanceService);
  private readonly router = inject(Router);

  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly submitted = signal(false);
  readonly statusMessage = signal<AuthActionResult | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    rememberMe: [false],
  });

  togglePasswordVisibility(): void {
    this.showPassword.update((current) => !current);
  }

  hasError(controlName: 'email' | 'password'): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.touched || this.submitted());
  }

  onSubmit(): void {
    this.submitted.set(true);
    this.statusMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.authService
      .login(this.form.getRawValue())
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (result) => {
          this.statusMessage.set(result);
          if (result.success) {
            this.navigateAfterLogin();
          }
        },
        error: () =>
          this.statusMessage.set({
            success: false,
            message: 'Ocurrió un error al iniciar sesión. Intenta nuevamente.',
          }),
      });
  }

  loginDemo(): void {
    this.statusMessage.set(null);
    const typedEmail = this.form.controls.email.value.trim();
    const result = this.authService.loginDemo(typedEmail || 'finops.demo@hackathon.aws');
    this.statusMessage.set(result);
    if (result.success) {
      this.navigateAfterLogin();
    }
  }

  private navigateAfterLogin(): void {
    this.financeService.loadSummary().subscribe({
      next: () => {
        const target = this.financeService.onboardingCompleted()
          ? '/app/radar'
          : '/app/onboarding';
        void this.router.navigate([target]);
      },
      error: () => {
        void this.router.navigate(['/app/radar']);
      },
    });
  }
}
