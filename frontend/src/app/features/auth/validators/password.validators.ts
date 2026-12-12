import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export interface CognitoPasswordPolicyStatus {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  passedCount: number;
  allMet: boolean;
}

/**
 * Evalúa los 5 requisitos de la política de contraseñas configurada en AWS Cognito.
 */
export function evaluateCognitoPasswordPolicy(password: string): CognitoPasswordPolicyStatus {
  const value = password ?? '';
  const minLength = value.length >= 8;
  const hasUppercase = /[A-Z]/.test(value);
  const hasLowercase = /[a-z]/.test(value);
  const hasNumber = /\d/.test(value);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(value);

  const checks = [minLength, hasUppercase, hasLowercase, hasNumber, hasSpecial];
  const passedCount = checks.filter(Boolean).length;

  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecial,
    passedCount,
    allMet: passedCount === checks.length,
  };
}

/**
 * Validador Angular que exige cumplir la política de contraseñas de AWS Cognito.
 */
export function cognitoPasswordPolicyValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '');
    if (!value) {
      return null;
    }
    const status = evaluateCognitoPasswordPolicy(value);
    return status.allMet ? null : { cognitoPolicy: status };
  };
}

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
 * Calcula un puntaje de fortaleza de contraseña (0 a 3) alineado con la política de AWS Cognito.
 */
export function calculatePasswordStrength(password: string): number {
  if (!password) {
    return 0;
  }
  const { passedCount, allMet } = evaluateCognitoPasswordPolicy(password);
  if (allMet) {
    return 3;
  }
  if (passedCount >= 3) {
    return 2;
  }
  return passedCount >= 1 ? 1 : 0;
}
