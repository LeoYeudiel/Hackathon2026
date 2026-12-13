import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthActionResult } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  calculatePasswordStrength,
  cognitoPasswordPolicyValidator,
  evaluateCognitoPasswordPolicy,
  passwordsMatchValidator,
} from '../validators/password.validators';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './register.component.html',
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly submitted = signal(false);
  readonly confirmSubmitted = signal(false);
  readonly confirmStep = signal(false);
  readonly registeredEmail = signal('');
  readonly statusMessage = signal<AuthActionResult | null>(null);
  readonly passwordValue = signal('');

  readonly passwordStrength = computed(() => calculatePasswordStrength(this.passwordValue()));
  readonly passwordPolicy = computed(() => evaluateCognitoPasswordPolicy(this.passwordValue()));

  readonly form = this.fb.nonNullable.group(
    {
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
      email: ['', [Validators.required, Validators.email]],
      password: [
        '',
        [Validators.required, Validators.minLength(8), cognitoPasswordPolicyValidator()],
      ],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator('password', 'confirmPassword') },
  );

  readonly confirmCodeForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(8)]],
  });

  constructor() {
    this.form.controls.password.valueChanges.subscribe((value) => {
      this.passwordValue.set(value);
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((current) => !current);
  }

  hasError(controlName: 'fullName' | 'email' | 'password' | 'confirmPassword'): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.touched || this.submitted());
  }

  hasConfirmCodeError(): boolean {
    const control = this.confirmCodeForm.controls.code;
    return control.invalid && (control.touched || this.confirmSubmitted());
  }

  hasMismatchError(): boolean {
    const confirmControl = this.form.controls.confirmPassword;
    return (
      this.form.hasError('passwordsMismatch') &&
      (confirmControl.touched || this.submitted())
    );
  }

  strengthLabel(): string {
    switch (this.passwordStrength()) {
      case 1:
        return 'Débil';
      case 2:
        return 'Media';
      case 3:
        return 'Fuerte';
      default:
        return 'Muy corta';
    }
  }

  onSubmit(): void {
    this.submitted.set(true);
    this.statusMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { fullName, email, password } = this.form.getRawValue();
    this.isSubmitting.set(true);

    this.authService
      .register({ fullName: fullName.trim(), email: email.trim(), password })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (result) => {
          this.statusMessage.set(result);
          if (result.success && result.requiresConfirmation) {
            this.registeredEmail.set(email.trim());
            this.confirmStep.set(true);
          }
        },
        error: () =>
          this.statusMessage.set({
            success: false,
            message: 'No se pudo crear la cuenta. Intenta nuevamente.',
          }),
      });
  }

  onConfirmSignUp(): void {
    this.confirmSubmitted.set(true);
    this.statusMessage.set(null);

    if (this.confirmCodeForm.invalid) {
      this.confirmCodeForm.markAllAsTouched();
      return;
    }

    const code = this.confirmCodeForm.controls.code.value.trim();
    this.isSubmitting.set(true);

    this.authService
      .confirmRegistration({ email: this.registeredEmail(), code })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (result) => {
          this.statusMessage.set(result);
          if (result.success) {
            setTimeout(() => {
              void this.router.navigate(['/auth/login']);
            }, 900);
          }
        },
        error: () =>
          this.statusMessage.set({
            success: false,
            message: 'No se pudo confirmar la cuenta. Verifica el código.',
          }),
      });
  }
}
