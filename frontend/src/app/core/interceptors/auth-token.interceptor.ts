import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthSessionStore } from '../services/auth-session.store';
import { I18nService } from '../services/i18n.service';

/**
 * Adjunta el JWT de Cognito (desde memoria, sin localStorage), Accept-Language y X-Workspace-Id
 * únicamente a las peticiones dirigidas a nuestro backend (environment.apiUrl).
 * Nunca agrega Authorization a URLs prefirmadas de Amazon S3 para no invalidar la firma SigV4.
 */
export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const sessionStore = inject(AuthSessionStore);
  const i18n = inject(I18nService);
  const token = sessionStore.accessToken();
  const user = sessionStore.currentUser();
  const hasValidJwt = Boolean(token && token.split('.').length === 3);

  const headersToSet: Record<string, string> = {};
  if (hasValidJwt && token) {
    headersToSet['Authorization'] = `Bearer ${token}`;
  }
  if (!req.headers.has('Accept-Language')) {
    headersToSet['Accept-Language'] = i18n.lang();
  }

  const workspaceCandidate = user?.id?.trim() || user?.email?.trim();
  if (workspaceCandidate && !req.headers.has('X-Workspace-Id')) {
    headersToSet['X-Workspace-Id'] = workspaceCandidate.slice(0, 80);
  }

  const outgoingReq =
    Object.keys(headersToSet).length > 0 ? req.clone({ setHeaders: headersToSet }) : req;

  return next(outgoingReq).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && hasValidJwt) {
        sessionStore.accessToken.set(null);
      }
      return throwError(() => err);
    }),
  );
};
