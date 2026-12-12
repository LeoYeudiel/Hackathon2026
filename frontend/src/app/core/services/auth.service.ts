import { computed, Injectable, signal } from '@angular/core';
import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignIn,
  confirmSignUp,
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
  AuthMode,
  AuthUserProfile,
  ConfirmRegisterRequest,
  ConfirmResetPasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  ProfileActivityItem,
  RegisterRequest,
} from '../models/auth.models';

const STORAGE_KEY = 'auth_user';
const TOKEN_KEY = 'access_token';
const AUTH_MODE_KEY = 'auth_mode';

const INITIAL_ACTIVITY: ProfileActivityItem[] = [
  {
    id: 'act-01',
    action: 'Ingesta dataset AWS Billing CUR',
    detail: '100,000 registros normalizados hacia esquema FOCUS',
    date: '2026-12-12 09:45',
    device: 'Edge • Windows 11',
  },
  {
    id: 'act-02',
    action: 'Ejecución de demo 1M registros',
    detail: 'Correlación streaming de 10 fuentes cloud AWS en ~6s',
    date: '2026-12-12 09:10',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-03',
    action: 'Actualización de presupuesto Cloud',
    detail: 'Presupuesto mensual AWS fijado en $185,000 USD (alerta 80%)',
    date: '2026-12-11 19:20',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-04',
    action: 'Hallazgo Amazon Bedrock marcado en progreso',
    detail: 'Revisión de tokens en modelos premium vs Haiku',
    date: '2026-12-11 16:40',
    device: 'Safari • macOS',
  },
  {
    id: 'act-05',
    action: 'Detección de volúmenes EBS huérfanos',
    detail: 'Identificados 42 volúmenes unattached en us-east-2',
    date: '2026-12-10 14:22',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-06',
    action: 'Validación de vista SQL Amazon Athena',
    detail: 'Consulta vw_cloud_finops_efficiency sobre 10 tablas',
    date: '2026-12-10 11:05',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-07',
    action: 'Exportación de directorio FinOps a Excel',
    detail: 'Descarga de roles y permisos de acceso (12 registros)',
    date: '2026-12-09 18:10',
    device: 'Firefox • macOS',
  },
  {
    id: 'act-08',
    action: 'Personalización de interfaz Glassmorphism',
    detail: 'Color de acento y preferencias de tema sincronizadas',
    date: '2026-12-08 20:30',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-09',
    action: 'Auditoría de etiquetas Owner en EC2/RDS',
    detail: 'Detección de gasto untagged en entornos dev/staging',
    date: '2026-12-07 12:18',
    device: 'Chrome • Windows 11',
  },
  {
    id: 'act-10',
    action: 'Verificación de seguridad AWS Cognito',
    detail: 'Validación de sesión OAuth2 JWT y políticas de acceso',
    date: '2026-12-06 08:05',
    device: 'Edge • Windows 11',
  },
];

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentUserSignal = signal<AuthUserProfile | null>(this.loadStoredUser());
  private readonly authModeSignal = signal<AuthMode>(this.loadAuthMode());
  private readonly recentActivitySignal = signal<ProfileActivityItem[]>(INITIAL_ACTIVITY);

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly authMode = this.authModeSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);
  readonly recentActivity = this.recentActivitySignal.asReadonly();
  readonly isCognitoConfigured = computed(() =>
    Boolean(environment.cognito?.userPoolId && environment.cognito?.userPoolClientId),
  );

  constructor() {
    if (this.isCognitoConfigured()) {
      Amplify.configure({
        Auth: {
          Cognito: {
            userPoolId: environment.cognito.userPoolId,
            userPoolClientId: environment.cognito.userPoolClientId,
          },
        },
      });

      if (this.currentUserSignal() && this.authModeSignal() === 'cognito') {
        void this.refreshCognitoSession();
      }
    }
  }

  login(request: LoginRequest): Observable<AuthActionResult> {
    if (!this.isCognitoConfigured()) {
      const result = this.loginDemo(request.email);
      return of(result);
    }

    return from(this.executeCognitoLogin(request)).pipe(
      map((message) => ({
        success: true,
        message,
        authMode: 'cognito' as const,
      })),
      catchError((err: unknown) =>
        of({
          success: false,
          message: this.formatCognitoError(err, 'Error al iniciar sesión con AWS Cognito.'),
        }),
      ),
    );
  }

  loginDemo(email = 'finops.demo@hackathon.aws'): AuthActionResult {
    const cleanEmail = email.trim() || 'finops.demo@hackathon.aws';
    this.clearTokens();

    const profile: AuthUserProfile = {
      ...this.buildProfileFromEmail(cleanEmail),
      id: 'demo-finops-workspace',
      fullName:
        cleanEmail === 'finops.demo@hackathon.aws'
          ? 'Arquitecto FinOps (Demo)'
          : this.buildProfileFromEmail(cleanEmail).fullName,
      role: 'ADMIN',
      department: 'FinOps & Cloud AWS',
      currency: 'USD',
    };

    this.authModeSignal.set('demo');
    this.saveAuthMode('demo', false);
    this.currentUserSignal.set(profile);
    this.saveStoredUser(profile, false);

    return {
      success: true,
      message: `Sesión Demo FinOps iniciada (${cleanEmail}). Conectado al motor local.`,
      authMode: 'demo',
    };
  }

  private async executeCognitoLogin(request: LoginRequest): Promise<string> {
    const email = request.email.trim();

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

    const session = await fetchAuthSession();
    const accessToken = session.tokens?.accessToken?.toString();

    if (!accessToken) {
      throw new Error('Cognito no devolvió un access_token válido.');
    }

    this.saveToken(accessToken, request.rememberMe);
    this.authModeSignal.set('cognito');
    this.saveAuthMode('cognito', request.rememberMe);

    const profile = this.buildProfileFromSession(email, session);
    this.currentUserSignal.set(profile);
    this.saveStoredUser(profile, request.rememberMe);

    return `Bienvenido de nuevo (${profile.email}). Sesión autenticada con AWS Cognito.`;
  }

  private async refreshCognitoSession(): Promise<void> {
    try {
      const session = await fetchAuthSession();
      const accessToken = session.tokens?.accessToken?.toString();
      if (!accessToken) {
        return;
      }
      const rememberMe = this.isStoredInLocalStorage();
      this.saveToken(accessToken, rememberMe);
    } catch {
      // Ignorar fallos silenciosos al refrescar en segundo plano
    }
  }

  register(request: RegisterRequest): Observable<AuthActionResult> {
    if (!this.isCognitoConfigured()) {
      return of({
        success: false,
        message: 'AWS Cognito no está configurado. Usa el acceso rápido Demo FinOps en el login.',
      });
    }

    const cleanEmail = request.email.trim();
    const cleanName = request.fullName.trim();

    return from(
      signUp({
        username: cleanEmail,
        password: request.password,
        options: {
          userAttributes: {
            email: cleanEmail,
            name: cleanName,
          },
        },
      }),
    ).pipe(
      map((res) => {
        const needsConfirm = res.nextStep?.signUpStep === 'CONFIRM_SIGN_UP';
        return {
          success: true,
          requiresConfirmation: needsConfirm,
          message: needsConfirm
            ? `Cuenta creada para ${cleanEmail}. Ingresa el código enviado a tu correo para confirmarla.`
            : `Cuenta creada para ${cleanEmail}. Ya puedes iniciar sesión.`,
        };
      }),
      catchError((err: unknown) =>
        of({
          success: false,
          message: this.formatCognitoError(err, 'No se pudo crear la cuenta en Cognito.'),
        }),
      ),
    );
  }

  confirmRegistration(request: ConfirmRegisterRequest): Observable<AuthActionResult> {
    return from(
      confirmSignUp({
        username: request.email.trim(),
        confirmationCode: request.code.trim(),
      }),
    ).pipe(
      map(() => ({
        success: true,
        message: `Cuenta confirmada para ${request.email.trim()}. Ya puedes iniciar sesión.`,
      })),
      catchError((err: unknown) =>
        of({
          success: false,
          message: this.formatCognitoError(
            err,
            'Código inválido o expirado al confirmar la cuenta.',
          ),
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
          message: this.formatCognitoError(err, 'No se pudo solicitar el cambio de contraseña.'),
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
          message: this.formatCognitoError(
            err,
            'Código inválido o error al actualizar contraseña.',
          ),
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
    const wasCognito = this.authModeSignal() === 'cognito';
    this.currentUserSignal.set(null);
    this.authModeSignal.set('demo');

    if (wasCognito && this.isCognitoConfigured()) {
      signOut().catch(() => undefined);
    }

    this.clearTokens();
    try {
      window.localStorage?.removeItem(STORAGE_KEY);
      window.sessionStorage?.removeItem(STORAGE_KEY);
      window.localStorage?.removeItem(AUTH_MODE_KEY);
      window.sessionStorage?.removeItem(AUTH_MODE_KEY);
    } catch {
      // Ignora errores si el almacenamiento está restringido
    }
  }

  private buildProfileFromSession(
    fallbackEmail: string,
    session: Awaited<ReturnType<typeof fetchAuthSession>>,
  ): AuthUserProfile {
    const idPayload = (session.tokens?.idToken?.payload ?? {}) as Record<string, unknown>;
    const accessPayload = (session.tokens?.accessToken?.payload ?? {}) as Record<string, unknown>;

    const emailClaim =
      typeof idPayload['email'] === 'string' && idPayload['email'].trim()
        ? idPayload['email'].trim()
        : fallbackEmail.trim();
    const base = this.buildProfileFromEmail(emailClaim);

    const sub =
      typeof accessPayload['sub'] === 'string'
        ? accessPayload['sub']
        : typeof idPayload['sub'] === 'string'
          ? idPayload['sub']
          : base.id;

    const claimName = typeof idPayload['name'] === 'string' ? idPayload['name'].trim() : '';
    const groupsRaw = accessPayload['cognito:groups'] ?? idPayload['cognito:groups'];
    const groups = Array.isArray(groupsRaw)
      ? groupsRaw.map((g) => String(g).toUpperCase())
      : [];

    const role: 'ADMIN' | 'USER' =
      groups.includes('ADMIN') || groups.includes('ROLE_ADMIN') ? 'ADMIN' : 'USER';

    return {
      ...base,
      id: sub,
      fullName: claimName || base.fullName,
      email: emailClaim,
      role: groups.length > 0 ? role : 'ADMIN',
      currency: 'USD',
    };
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
      department: 'FinOps & Cloud AWS',
      phone: '+52 55 4120 8890',
      bio: 'Arquitecto FinOps enfocado en detección de anomalías y optimización de costos AWS.',
      currency: 'USD',
      memberSince: '2025-03-15',
    };
  }

  private formatCognitoError(err: unknown, fallback: string): string {
    if (!(err instanceof Error)) {
      return fallback;
    }
    const name = (err as { name?: string }).name ?? '';
    const msg = err.message ?? '';

    if (name === 'NotAuthorizedException' || msg.includes('Incorrect username or password')) {
      return 'Correo o contraseña incorrectos en AWS Cognito.';
    }
    if (name === 'UserNotFoundException') {
      return 'No existe una cuenta registrada con ese correo electrónico.';
    }
    if (name === 'UserNotConfirmedException') {
      return 'Tu cuenta aún no está confirmada. Revisa tu correo para activarla.';
    }
    if (name === 'UsernameExistsException') {
      return 'Ya existe una cuenta registrada con este correo electrónico.';
    }
    if (name === 'CodeMismatchException') {
      return 'El código de verificación ingresado es incorrecto.';
    }
    if (name === 'ExpiredCodeException') {
      return 'El código de verificación ha expirado. Solicita uno nuevo.';
    }
    if (name === 'NetworkError' || msg.toLowerCase().includes('network')) {
      return 'No se pudo conectar con AWS Cognito. Puedes usar el acceso rápido Demo FinOps (Local).';
    }
    return msg || fallback;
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

  private loadAuthMode(): AuthMode {
    try {
      const stored =
        window.localStorage?.getItem(AUTH_MODE_KEY) ??
        window.sessionStorage?.getItem(AUTH_MODE_KEY);
      return stored === 'cognito' ? 'cognito' : 'demo';
    } catch {
      return 'demo';
    }
  }

  private isStoredInLocalStorage(): boolean {
    try {
      return window.localStorage?.getItem(STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  }

  private saveToken(token: string, rememberMe: boolean): void {
    try {
      this.clearTokens();
      if (rememberMe) {
        window.localStorage?.setItem(TOKEN_KEY, token);
      } else {
        window.sessionStorage?.setItem(TOKEN_KEY, token);
      }
    } catch {
      // Ignora errores de almacenamiento
    }
  }

  private clearTokens(): void {
    try {
      window.localStorage?.removeItem(TOKEN_KEY);
      window.sessionStorage?.removeItem(TOKEN_KEY);
    } catch {
      // Ignora errores
    }
  }

  private saveAuthMode(mode: AuthMode, rememberMe: boolean): void {
    try {
      window.localStorage?.removeItem(AUTH_MODE_KEY);
      window.sessionStorage?.removeItem(AUTH_MODE_KEY);
      if (rememberMe) {
        window.localStorage?.setItem(AUTH_MODE_KEY, mode);
      } else {
        window.sessionStorage?.setItem(AUTH_MODE_KEY, mode);
      }
    } catch {
      // Ignora errores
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
