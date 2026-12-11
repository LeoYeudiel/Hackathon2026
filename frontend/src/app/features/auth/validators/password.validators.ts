import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Valida que dos controles de un FormGroup coincidan (por ejemplo password y confirmPassword).
 */
export function passwordsMatchValidator(
  passwordKey: string,
  confirmPasswordKey: string,
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const password = group.get(passwordKey)?.value;
    const confirmPassword = group.get(confirmPasswordKey)?.value;

    if (!password || !confirmPassword) {
      return null;
    }

    return password === confirmPassword ? null : { passwordsMismatch: true };
  };
}

/**
 * Calcula un puntaje sencillo de fortaleza de contraseña (0 a 3) para feedback visual.
 */
export function calculatePasswordStrength(password: string): number {
  if (!password) {
    return 0;
  }
  let score = 0;
  if (password.length >= 8) {
    score++;
  }
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) {
    score++;
  }
  if (/\d/.test(password)) {
    score++;
  }
  return score;
}
