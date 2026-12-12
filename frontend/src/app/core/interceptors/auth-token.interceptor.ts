import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

const TOKEN_STORAGE_KEY = 'access_token';
const USER_STORAGE_KEY = 'auth_user';

/**
 * Adjunta el JWT de Cognito (si existe y tiene estructura JWT válida) y X-Workspace-Id
 * únicamente a las peticiones dirigidas a nuestro backend (environment.apiUrl).
 * Nunca agrega Authorization a URLs prefirmadas de Amazon S3 para no invalidar la firma SigV4.
 */
export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const token = readStoredToken();
  const workspaceId = readWorkspaceId();
  const hasValidJwt = Boolean(token && token.split('.').length === 3);

  const headersToSet: Record<string, string> = {};
  if (hasValidJwt && token) {
    headersToSet['Authorization'] = `Bearer ${token}`;
  }
  if (workspaceId && !req.headers.has('X-Workspace-Id')) {
    headersToSet['X-Workspace-Id'] = workspaceId;
  }

  const outgoingReq =
    Object.keys(headersToSet).length > 0 ? req.clone({ setHeaders: headersToSet }) : req;

  return next(outgoingReq).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && hasValidJwt) {
        clearStoredToken();
      }
      return throwError(() => err);
    }),
  );
};

function readStoredToken(): string | null {
  try {
    return (
      window.localStorage?.getItem(TOKEN_STORAGE_KEY) ??
      window.sessionStorage?.getItem(TOKEN_STORAGE_KEY) ??
      null
    );
  } catch {
    return null;
  }
}

function clearStoredToken(): void {
  try {
    window.localStorage?.removeItem(TOKEN_STORAGE_KEY);
    window.sessionStorage?.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignora errores de almacenamiento restringido
  }
}

function readWorkspaceId(): string | null {
  try {
    const rawUser =
      window.localStorage?.getItem(USER_STORAGE_KEY) ??
      window.sessionStorage?.getItem(USER_STORAGE_KEY);
    if (!rawUser) {
      return null;
    }
    const parsed = JSON.parse(rawUser) as { id?: string; email?: string };
    const candidate = parsed.id?.trim() || parsed.email?.trim();
    return candidate ? candidate.slice(0, 80) : null;
  } catch {
    return null;
  }
}
