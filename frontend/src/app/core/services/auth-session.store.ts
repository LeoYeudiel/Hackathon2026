import { computed, Injectable, signal } from '@angular/core';
import { AuthMode, AuthUserProfile } from '../models/auth.models';

/**
 * Almacén en memoria (sin localStorage/sessionStorage ni HttpClient) para evitar
 * dependencias circulares entre authTokenInterceptor y AuthService.
 */
@Injectable({ providedIn: 'root' })
export class AuthSessionStore {
  readonly currentUser = signal<AuthUserProfile | null>(null);
  readonly authMode = signal<AuthMode>('demo');
  readonly accessToken = signal<string | null>(null);

  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly isAdmin = computed(() => this.currentUser()?.role === 'ADMIN');

  clear(): void {
    this.currentUser.set(null);
    this.accessToken.set(null);
    this.authMode.set('demo');
  }
}
