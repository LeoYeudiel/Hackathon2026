import { computed, Injectable, signal } from '@angular/core';
import { delay, Observable, of, tap } from 'rxjs';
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

/**
 * Servicio de autenticacion desacoplado.
 * Actualmente simula respuestas asincronas y sesion local para validar los flujos de UI.
 * Para produccion con AWS, conectar estos metodos con AWS Amplify Auth o Cognito Identity Provider.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentUserSignal = signal<AuthUserProfile | null>(this.loadStoredUser());
  private readonly recentActivitySignal = signal<ProfileActivityItem[]>(INITIAL_ACTIVITY);

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);
  readonly recentActivity = this.recentActivitySignal.asReadonly();

  login(request: LoginRequest): Observable<AuthActionResult> {
    // TODO: Integrar signIn() de AWS Amplify / Cognito y almacenar JWT para llamadas a environment.apiUrl
    return of({
      success: true,
      message: `Bienvenido de nuevo (${request.email}). Listo para conectar con AWS Cognito.`,
    }).pipe(
      delay(600),
      tap((result) => {
        if (result.success) {
          const profile = this.buildProfileFromEmail(request.email);
          this.currentUserSignal.set(profile);
          this.saveStoredUser(profile, request.rememberMe);
        }
      }),
    );
  }

  register(request: RegisterRequest): Observable<AuthActionResult> {
    // TODO: Integrar signUp() de AWS Amplify / Cognito para enviar codigo de verificacion al correo
    return of({
      success: true,
      message: `Cuenta creada para ${request.email}. Revisa tu correo para confirmar tu registro.`,
    }).pipe(delay(600));
  }

  requestPasswordReset(request: ForgotPasswordRequest): Observable<AuthActionResult> {
    // TODO: Integrar resetPassword() de AWS Amplify / Cognito
    return of({
      success: true,
      message: `Hemos enviado un codigo de verificacion a ${request.email}.`,
    }).pipe(delay(600));
  }

  confirmPasswordReset(request: ConfirmResetPasswordRequest): Observable<AuthActionResult> {
    // TODO: Integrar confirmResetPassword() de AWS Amplify / Cognito con request.code y request.newPassword
    return of({
      success: true,
      message: `Contrasena actualizada para ${request.email}. Ya puedes iniciar sesion.`,
    }).pipe(delay(600));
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
    try {
      window.localStorage?.removeItem(STORAGE_KEY);
      window.sessionStorage?.removeItem(STORAGE_KEY);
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
