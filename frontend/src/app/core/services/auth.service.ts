import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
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
import { catchError, firstValueFrom, from, map, Observable, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthActionResult,
  AuthUserProfile,
  ConfirmRegisterRequest,
  ConfirmResetPasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  ProfileActivityItem,
  RegisterRequest,
  UpdateProfileRequest,
} from '../models/auth.models';
import { AuthSessionStore } from './auth-session.store';
import { CurrencyService } from './currency.service';
import { I18nService } from './i18n.service';
import { ThemeService } from './theme.service';

interface BackendUserProfileDto {
  id: number;
  cognitoSub: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  bio: string | null;
  currency: string | null;
  language: string | null;
  themeMode: string | null;
  accentTheme: string | null;
  customAccentHex: string | null;
  role: 'ADMIN' | 'USER';
  active: boolean;
  createdAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly sessionStore = inject(AuthSessionStore);
  private readonly themeService = inject(ThemeService);
  private readonly currencyService = inject(CurrencyService);
  private readonly i18nService = inject(I18nService);
  private readonly recentActivitySignal = signal<ProfileActivityItem[]>([]);

  readonly currentUser = this.sessionStore.currentUser.asReadonly();
  readonly authMode = this.sessionStore.authMode.asReadonly();
  readonly isAuthenticated = this.sessionStore.isAuthenticated;
  readonly isAdmin = this.sessionStore.isAdmin;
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
    }
  }

  getAccessToken(): string | null {
    return this.sessionStore.accessToken();
  }

  clearAccessToken(): void {
    this.sessionStore.accessToken.set(null);
  }

  async ensureAuthenticated(): Promise<boolean> {
    if (this.sessionStore.currentUser() !== null) {
      return true;
    }

    if (!this.isCognitoConfigured()) {
      return false;
    }

    try {
      const session = await fetchAuthSession();
      const accessToken = session.tokens?.accessToken?.toString();
      if (!accessToken) {
        return false;
      }

      this.sessionStore.accessToken.set(accessToken);
      this.sessionStore.authMode.set('cognito');

      const fallbackProfile = this.buildProfileFromSession('usuario@hackathon.aws', session);
      this.sessionStore.currentUser.set(fallbackProfile);
      await this.syncProfileFromBackend(fallbackProfile);
      this.loadRecentActivity();
      return true;
    } catch {
      return false;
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
    this.sessionStore.accessToken.set(null);

    const profile: AuthUserProfile = {
      ...this.buildProfileFromEmail(cleanEmail),
      id: 'demo-finops-workspace',
      fullName:
        cleanEmail === 'finops.demo@hackathon.aws'
          ? 'Arquitecto FinOps (Demo)'
          : this.buildProfileFromEmail(cleanEmail).fullName,
      role: 'ADMIN',
      currency: 'USD',
    };

    this.sessionStore.authMode.set('demo');
    this.sessionStore.currentUser.set(profile);
    this.recentActivitySignal.set([]);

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

    this.sessionStore.accessToken.set(accessToken);
    this.sessionStore.authMode.set('cognito');

    const profile = this.buildProfileFromSession(email, session);
    this.sessionStore.currentUser.set(profile);
    await this.syncProfileFromBackend(profile);
    this.loadRecentActivity();

    return `Bienvenido de nuevo (${profile.email}). Sesión autenticada con AWS Cognito.`;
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
      switchMap((res) => {
        const needsConfirm = res.nextStep?.signUpStep === 'CONFIRM_SIGN_UP';
        const result: AuthActionResult = {
          success: true,
          requiresConfirmation: needsConfirm,
          message: needsConfirm
            ? `Cuenta creada para ${cleanEmail}. Ingresa el código enviado a tu correo para confirmarla.`
            : `Cuenta creada para ${cleanEmail}. Ya puedes iniciar sesión.`,
        };

        if (!this.http) {
          return of(result);
        }

        const cognitoSub = res.userId?.trim() || `pending-${cleanEmail}`;
        return this.http
          .post(`${environment.apiUrl}/public/register`, {
            cognitoSub,
            email: cleanEmail,
            fullName: cleanName,
          })
          .pipe(
            map(() => result),
            catchError(() => of(result)),
          );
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

  saveProfile(payload: UpdateProfileRequest): Observable<AuthActionResult> {
    const cleanPayload: UpdateProfileRequest = {
      fullName: payload.fullName.trim(),
      phone: payload.phone.trim(),
      bio: payload.bio.trim(),
      currency: payload.currency,
    };

    if (this.sessionStore.authMode() === 'cognito' && this.http) {
      return this.http
        .put<BackendUserProfileDto>(`${environment.apiUrl}/users/me`, cleanPayload)
        .pipe(
          map((remote) => {
            const current =
              this.sessionStore.currentUser() ?? this.buildProfileFromEmail(remote.email);
            this.sessionStore.currentUser.set(this.mergeBackendProfile(current, remote));
            this.currencyService.hydrateFromBackend(remote.currency);
            this.i18nService.hydrateFromBackend(remote.language);
            const en = this.i18nService.lang() === 'en';
            this.loadRecentActivity();
            return {
              success: true,
              message: en
                ? 'Your profile was saved to the database.'
                : 'Tu perfil se guardó en la base de datos correctamente.',
            };
          }),
          catchError(() =>
            of({
              success: false,
              message:
                this.i18nService.lang() === 'en'
                  ? 'Could not save profile on the server. Check your connection.'
                  : 'No se pudo guardar el perfil en el servidor. Verifica tu conexión.',
            }),
          ),
        );
    }

    const current =
      this.sessionStore.currentUser() ?? this.buildProfileFromEmail('usuario@hackathon.aws');
    this.sessionStore.currentUser.set({ ...current, ...cleanPayload });
    return of({
      success: true,
      message:
        this.i18nService.lang() === 'en'
          ? 'Profile updated in demo session.'
          : 'Perfil actualizado en sesión demo.',
    });
  }

  toggleRole(): Observable<AuthActionResult> {
    const nextRole: 'ADMIN' | 'USER' =
      this.sessionStore.currentUser()?.role === 'ADMIN' ? 'USER' : 'ADMIN';
    return this.setRole(nextRole);
  }

  setRole(targetRole: 'ADMIN' | 'USER'): Observable<AuthActionResult> {
    if (this.sessionStore.authMode() === 'cognito' && this.http) {
      return this.http
        .patch<BackendUserProfileDto>(`${environment.apiUrl}/users/me/role`, {
          role: targetRole,
        })
        .pipe(
          map((remote) => {
            const current =
              this.sessionStore.currentUser() ?? this.buildProfileFromEmail(remote.email);
            const merged = this.mergeBackendProfile(current, remote);
            this.sessionStore.currentUser.set(merged);
            this.loadRecentActivity();
            return {
              success: true,
              message:
                this.i18nService.lang() === 'en'
                  ? `Role updated in database to ${merged.role}.`
                  : `Rol actualizado en base de datos a ${merged.role}.`,
            };
          }),
          catchError(() =>
            of({
              success: false,
              message:
                this.i18nService.lang() === 'en'
                  ? 'Could not change role on the server.'
                  : 'No se pudo cambiar el rol en el servidor.',
            }),
          ),
        );
    }

    const current =
      this.sessionStore.currentUser() ?? this.buildProfileFromEmail('usuario@hackathon.aws');
    this.sessionStore.currentUser.set({ ...current, role: targetRole });
    return of({
      success: true,
      message:
        this.i18nService.lang() === 'en'
          ? `Role updated to ${targetRole} in demo mode.`
          : `Rol actualizado a ${targetRole} en modo demo.`,
    });
  }

  loadRecentActivity(): void {
    if (!this.http || this.sessionStore.authMode() !== 'cognito') {
      return;
    }

    this.http
      .get<Array<{ id: number | string; action: string; detail: string; date: string; device: string }>>(
        `${environment.apiUrl}/users/me/activity`,
      )
      .subscribe({
        next: (rows) => {
          this.recentActivitySignal.set(
            rows.map((r) => ({
              id: String(r.id),
              action: r.action,
              detail: r.detail,
              date: r.date,
              device: r.device,
            })),
          );
        },
        error: () => undefined,
      });
  }

  private async syncProfileFromBackend(fallback: AuthUserProfile): Promise<void> {
    if (!this.http || this.sessionStore.authMode() !== 'cognito') {
      return;
    }

    try {
      const remote = await firstValueFrom(
        this.http.post<BackendUserProfileDto>(`${environment.apiUrl}/users/me/sync`, {
          email: fallback.email,
          fullName: fallback.fullName,
        }),
      );
      if (remote) {
        this.sessionStore.currentUser.set(this.mergeBackendProfile(fallback, remote));
        this.currencyService.hydrateFromBackend(remote.currency);
        this.i18nService.hydrateFromBackend(remote.language);
        this.themeService.hydrateFromBackend(
          remote.themeMode,
          remote.accentTheme,
          remote.customAccentHex,
        );
      }
    } catch {
      // Mantiene el perfil derivado del token si el backend no responde
    }
  }

  private mergeBackendProfile(
    fallback: AuthUserProfile,
    remote: BackendUserProfileDto,
  ): AuthUserProfile {
    const useRemoteEmail =
      Boolean(remote.email) && !remote.email.endsWith('@cognito.local');
    const useRemoteName =
      Boolean(remote.fullName?.trim()) && !remote.fullName?.endsWith('@cognito.local');
    const validCurrency =
      remote.currency === 'MXN' || remote.currency === 'USD' || remote.currency === 'EUR'
        ? remote.currency
        : fallback.currency;

    return {
      ...fallback,
      id: remote.cognitoSub || fallback.id,
      email: useRemoteEmail ? remote.email : fallback.email,
      fullName: useRemoteName ? remote.fullName!.trim() : fallback.fullName,
      phone: remote.phone ?? fallback.phone,
      bio: remote.bio ?? fallback.bio,
      currency: validCurrency,
      language: remote.language === 'en' ? 'en' : 'es',
      role: remote.role === 'ADMIN' ? 'ADMIN' : 'USER',
      memberSince: remote.createdAt ? remote.createdAt.slice(0, 10) : fallback.memberSince,
    };
  }

  logout(): void {
    const wasCognito = this.sessionStore.authMode() === 'cognito';
    this.sessionStore.clear();
    this.recentActivitySignal.set([]);

    if (wasCognito && this.isCognitoConfigured()) {
      signOut().catch(() => undefined);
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
      role,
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
      role: 'USER',
      phone: '',
      bio: 'Arquitecto FinOps enfocado en detección de anomalías y optimización de costos AWS.',
      currency: 'USD',
      memberSince: new Date().toISOString().slice(0, 10),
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
    if (name === 'InvalidPasswordException') {
      return 'La contraseña no cumple la política: mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial.';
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
}
