export type AuthMode = 'cognito' | 'demo';

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
}

export interface ConfirmRegisterRequest {
  email: string;
  code: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ConfirmResetPasswordRequest {
  email: string;
  code: string;
  newPassword: string;
}

export interface UpdateProfileRequest {
  fullName: string;
  phone: string;
  bio: string;
  currency: 'MXN' | 'USD' | 'EUR';
}

export interface AuthActionResult {
  success: boolean;
  message: string;
  requiresConfirmation?: boolean;
  authMode?: AuthMode;
}

export interface AuthUserProfile {
  id: string;
  fullName: string;
  email: string;
  role: 'ADMIN' | 'USER';
  phone: string;
  bio: string;
  currency: 'MXN' | 'USD' | 'EUR';
  language?: 'es' | 'en';
  memberSince: string;
}

export interface ProfileActivityItem {
  id: string;
  action: string;
  detail: string;
  date: string;
  device: string;
}
