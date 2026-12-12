import { computed, Injectable, signal } from '@angular/core';
import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignIn,
  fetchAuthSession,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';
import { catchError, from, map, Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthActionResult,
  AuthUserProfile,
  ConfirmResetPasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  ProfileActivityItem,
  RegisterRequest,
} from '../models/auth.models';



const STORAGE_KEY = 'auth_user';
const TOKEN_KEY = 'access_token';

const INITIAL_ACTIVITY: ProfileActivityItem[] = [
  {
    id: 'act-01',
    action: 'Inicio de sesión exitoso',
    detail: 'Acceso autenticado al panel principal',
    date: '2026-12-09 19:45',
    device: 'Edge • Windows 11',
  },
  {
    id: 'act-02',
    action: 'Exportación de usuarios a Excel',
    detail: 'Descarga del listado completo (12 registros)',
    date: '2026-12-09 18:10',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-03',
    action: 'Actualización de ingreso programado',
    detail: 'Configuración quincenal actualizada a $32,000 MXN',
    date: '2026-12-08 21:15',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-04',
    action: 'Registro de nuevo gasto',
    detail: 'Suscripción AWS / Cloud Labs por $1,450 MXN',
    date: '2026-12-07 14:22',
    device: 'Safari • iOS',
  },
  {
    id: 'act-05',
    action: 'Habilitación de usuario',
    detail: 'Se habilitó la cuenta de Sofía Mendoza',
    date: '2026-12-06 11:04',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-06',
    action: 'Cambio de tema visual',
    detail: 'Preferencia cambiada a modo oscuro',
    date: '2026-12-05 20:30',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-07',
    action: 'Actualización de perfil',
    detail: 'Se actualizó el número telefónico de contacto',
    date: '2026-12-04 16:48',
    device: 'Firefox • macOS',
  },
  {
    id: 'act-08',
    action: 'Revisión de balance mensual',
    detail: 'Consulta de comparativa egresos vs ingresos Q4',
    date: '2026-12-03 09:50',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-09',
    action: 'Alta de usuario en plataforma',
    detail: 'Se creó el usuario Diego Navarro (Producto)',
    date: '2026-12-02 12:18',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-10',
    action: 'Verificación de seguridad AWS Cognito',
    detail: 'Validación de sesión y políticas de acceso',
    date: '2026-12-01 08:05',
    device: 'Edge • Windows 11',
  },
];

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentUserSignal = signal<AuthUserProfile | null>(this.loadStoredUser());
  private readonly recentActivitySignal = signal<ProfileActivityItem[]>(INITIAL_ACTIVITY);

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);
  readonly recentActivity = this.recentActivitySignal.asReadonly();

  constructor() {
    // Aquí se inicializa Amplify con los IDs de tus archivos environment.ts / environment.prod.ts
    if (environment.cognito?.userPoolId && environment.cognito?.userPoolClientId) {
      Amplify.configure({
        Auth: {
          Cognito: {
            userPoolId: environment.cognito.userPoolId,
            userPoolClientId: environment.cognito.userPoolClientId,
          },
        },
      });
    }
  }

  login(request: LoginRequest): Observable<AuthActionResult> {
    return from(this.executeCognitoLogin(request)).pipe(
      map((message) => ({
        success: true,
        message,
      })),
      catchError((err: unknown) => {
        const errorMessage =
          err instanceof Error ? err.message : 'Error al iniciar sesión con AWS Cognito.';
        return of({
          success: false,
          message: errorMessage,
        });
      }),
    );
  }

  private async executeCognitoLogin(request: LoginRequest): Promise<string> {
    const email = request.email.trim();

    // Si había una sesión abierta previa en Amplify, la cerramos antes de iniciar otra
    try {
      await signOut();
    } catch {
      // Ignorar si no había sesión previa
    }

    const { isSignedIn, nextStep } = await signIn({
      username: email,
      password: request.password,
    });

    if (!isSignedIn) {
      if (nextStep.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
        const confirmResult = await confirmSignIn({
          challengeResponse: request.password,
        });
        if (!confirmResult.isSignedIn) {
          throw new Error('No se pudo confirmar la contraseña nueva.');
        }
      } else {
        throw new Error(`Paso adicional requerido por Cognito: ${nextStep.signInStep}`);
      }
    }

    // Obtenemos el JWT real de Cognito
    const session = await fetchAuthSession();
    const accessToken = session.tokens?.accessToken?.toString();

    if (!accessToken) {
      throw new Error('Cognito no devolvió un access_token válido.');
    }

    // Guardamos el token para que auth-token.interceptor.ts lo envíe al backend Spring Boot
    window.localStorage?.setItem(TOKEN_KEY, accessToken);

    const profile = this.buildProfileFromEmail(email);
    this.currentUserSignal.set(profile);
    this.saveStoredUser(profile, request.rememberMe);

    return `Bienvenido de nuevo (${email}). Sesión autenticada con AWS Cognito.`;
  }

  register(request: RegisterRequest): Observable<AuthActionResult> {
    return from(
      signUp({
        username: request.email.trim(),
        password: request.password,
        options: {
          userAttributes: {
            email: request.email.trim(),
          },
        },
      }),
    ).pipe(
      map(() => ({
        success: true,
        message: `Cuenta creada para ${request.email}. Revisa tu correo para confirmar tu registro.`,
      })),
      catchError((err: unknown) =>
        of({
          success: false,
          message: err instanceof Error ? err.message : 'No se pudo crear la cuenta en Cognito.',
        }),
      ),
    );
  }

  requestPasswordReset(request: ForgotPasswordRequest): Observable<AuthActionResult> {
    return from(resetPassword({ username: request.email.trim() })).pipe(
      map(() => ({
        success: true,
        message: `Hemos enviado un código de verificación a ${request.email}.`,
      })),
      catchError((err: unknown) =>
        of({
          success: false,
          message:
            err instanceof Error ? err.message : 'No se pudo solicitar el cambio de contraseña.',
        }),
      ),
    );
  }

  confirmPasswordReset(request: ConfirmResetPasswordRequest): Observable<AuthActionResult> {
    return from(
      confirmResetPassword({
        username: request.email.trim(),
        confirmationCode: request.code.trim(),
        newPassword: request.newPassword,
      }),
    ).pipe(
      map(() => ({
        success: true,
        message: `Contraseña actualizada para ${request.email}. Ya puedes iniciar sesión.`,
      })),
      catchError((err: unknown) =>
        of({
          success: false,
          message:
            err instanceof Error ? err.message : 'Código inválido o error al actualizar contraseña.',
        }),
      ),
    );
  }

  updateProfile(patch: Partial<AuthUserProfile>): AuthUserProfile {
    const current = this.currentUserSignal() ?? this.buildProfileFromEmail('usuario@hackathon.aws');
    const updated: AuthUserProfile = { ...current, ...patch };
    this.currentUserSignal.set(updated);
    this.persistActiveStorage(updated);
    return updated;
  }

  logout(): void {
    this.currentUserSignal.set(null);
    signOut().catch(() => { });
    try {
      window.localStorage?.removeItem(STORAGE_KEY);
      window.sessionStorage?.removeItem(STORAGE_KEY);
      window.localStorage?.removeItem(TOKEN_KEY);
    } catch {
      // Ignora errores si el almacenamiento está restringido
    }
  }

  private buildProfileFromEmail(email: string): AuthUserProfile {
    const cleanEmail = email.trim();
    const localPart = cleanEmail.split('@')[0] || 'Usuario';
    const derivedName = localPart
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');

    return {
      id: 'usr-cognito-001',
      fullName: derivedName || 'Usuario Hackathon',
      email: cleanEmail,
      role: 'ADMIN',
      department: 'Ingeniería Cloud',
      phone: '+52 55 4120 8890',
      bio: 'Administrador de arquitectura modular y control financiero sobre AWS.',
      currency: 'MXN',
      memberSince: '2025-03-15',
    };
  }

  private loadStoredUser(): AuthUserProfile | null {
    try {
      const raw =
        window.localStorage?.getItem(STORAGE_KEY) ??
        window.sessionStorage?.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as AuthUserProfile;
    } catch {
      return null;
    }
  }

  private saveStoredUser(profile: AuthUserProfile, rememberMe: boolean): void {
    try {
      const serialized = JSON.stringify(profile);
      window.localStorage?.removeItem(STORAGE_KEY);
      window.sessionStorage?.removeItem(STORAGE_KEY);
      if (rememberMe) {
        window.localStorage?.setItem(STORAGE_KEY, serialized);
      } else {
        window.sessionStorage?.setItem(STORAGE_KEY, serialized);
      }
    } catch {
      // Ignora errores de almacenamiento
    }
  }

  private persistActiveStorage(profile: AuthUserProfile): void {
    try {
      const serialized = JSON.stringify(profile);
      if (window.localStorage?.getItem(STORAGE_KEY) !== null) {
        window.localStorage.setItem(STORAGE_KEY, serialized);
      } else {
        window.sessionStorage?.setItem(STORAGE_KEY, serialized);
      }
    } catch {
      // Ignora errores de almacenamiento
    }
  }
}