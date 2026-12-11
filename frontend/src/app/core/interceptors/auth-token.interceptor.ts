import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';

const TOKEN_STORAGE_KEY = 'access_token';

/**
 * Adjunta el JWT de Cognito unicamente a las peticiones dirigidas a nuestro backend (environment.apiUrl).
 * Nunca agrega Authorization a URLs prefirmadas de Amazon S3 para no invalidar la firma SigV4.
 */
export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  let token: string | null = null;
  try {
    token =
      window.localStorage?.getItem(TOKEN_STORAGE_KEY) ??
      window.sessionStorage?.getItem(TOKEN_STORAGE_KEY) ??
      null;
  } catch {
    token = null;
  }

  if (!token) {
    return next(req);
  }

  const authorizedReq = req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
  });

  return next(authorizedReq);
};
