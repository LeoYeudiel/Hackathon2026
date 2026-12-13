import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthActionResult } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { passwordsMatchValidator } from '../validators/password.validators';

export type ForgotPasswordStep = 'request' | 'confirm' | 'done';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './forgot-password.component.html',
})
export class ForgotPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  readonly step = signal<ForgotPasswordStep>('request');
  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly requestSubmitted = signal(false);
  readonly confirmSubmitted = signal(false);
  readonly targetEmail = signal('');
  readonly statusMessage = signal<AuthActionResult | null>(null);

  readonly requestForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly confirmForm = this.fb.nonNullable.group(
    {
      code: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(8)]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator('newPassword', 'confirmPassword') },
  );

  togglePasswordVisibility(): void {
    this.showPassword.update((current) => !current);
  }

  hasRequestError(): boolean {
    const control = this.requestForm.controls.email;
    return control.invalid && (control.touched || this.requestSubmitted());
  }

  hasConfirmError(controlName: 'code' | 'newPassword' | 'confirmPassword'): boolean {
    const control = this.confirmForm.controls[controlName];
    return control.invalid && (control.touched || this.confirmSubmitted());
  }

  hasMismatchError(): boolean {
    const confirmControl = this.confirmForm.controls.confirmPassword;
    return (
      this.confirmForm.hasError('passwordsMismatch') &&
      (confirmControl.touched || this.confirmSubmitted())
    );
  }

  onRequestSubmit(): void {
    this.requestSubmitted.set(true);
    this.statusMessage.set(null);

    if (this.requestForm.invalid) {
      this.requestForm.markAllAsTouched();
      return;
    }

    const email = this.requestForm.controls.email.value.trim();
    this.isSubmitting.set(true);

    this.authService
      .requestPasswordReset({ email })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (result) => {
          this.targetEmail.set(email);
          this.statusMessage.set(result);
          if (result.success) {
            this.step.set('confirm');
          }
        },
        error: () =>
          this.statusMessage.set({
            success: false,
            message: 'No se pudo enviar el código de recuperación.',
          }),
      });
  }

  onResendCode(): void {
    const email = this.targetEmail();
    if (!email || this.isSubmitting()) {
      return;
    }
    this.isSubmitting.set(true);
    this.authService
      .requestPasswordReset({ email })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (result) => this.statusMessage.set(result),
        error: () =>
          this.statusMessage.set({
            success: false,
            message: 'No se pudo reenviar el código.',
          }),
      });
  }

  useAnotherEmail(): void {
    this.statusMessage.set(null);
    this.confirmSubmitted.set(false);
    this.confirmForm.reset();
    this.step.set('request');
  }

  onConfirmSubmit(): void {
    this.confirmSubmitted.set(true);
    this.statusMessage.set(null);

    if (this.confirmForm.invalid) {
      this.confirmForm.markAllAsTouched();
      return;
    }

    const { code, newPassword } = this.confirmForm.getRawValue();
    this.isSubmitting.set(true);

    this.authService
      .confirmPasswordReset({
        email: this.targetEmail(),
        code: code.trim(),
        newPassword,
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (result) => {
          this.statusMessage.set(result);
          if (result.success) {
            this.step.set('done');
          }
        },
        error: () =>
          this.statusMessage.set({
            success: false,
            message: 'No se pudo actualizar la contraseña. Verifica el código.',
          }),
      });
  }
}
