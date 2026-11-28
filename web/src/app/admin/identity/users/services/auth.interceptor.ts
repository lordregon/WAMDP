import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { PortalSessionService } from '../../services/portal-session.service';

/** `POST /auth/refresh` answers the same TokenPairEntity as the login endpoints. */
interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** One refresh at a time: parallel 401s share it instead of rotating the token twice. */
let inFlightRefresh: Observable<TokenPair> | null = null;

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return JSON.parse(atob(padded)) as Record<string, unknown>;
}

function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const payload = decodeJwtPayload(token);
    if (!payload) return true;
    const exp = payload['exp'];
    if (typeof exp !== 'number') return false;
    // Consider expired if it expires within the next 30 seconds
    return exp * 1000 <= Date.now() + 30000;
  } catch {
    return true;
  }
}

/** URLs that must never carry a token or trigger refresh-retries. */
const PUBLIC_AUTH_PATHS = ['/auth/admin/login', '/auth/google', '/auth/refresh', '/auth/password/setup'];
const LOGOUT_PATH = '/auth/logout';

/**
 * Exchanges the stored refresh token for a new pair (`POST /auth/refresh`).
 *
 * This used to POST the login endpoint with hardcoded development credentials, which not only ignored
 * the refresh token the API issues but also shipped a platform-admin password in the bundle. On failure
 * the session is cleared and the user is sent back to the login page.
 */
function refreshSession(http: HttpClient): Observable<TokenPair> {
  if (!inFlightRefresh) {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) {
      return throwError(() => new Error('No refresh token'));
    }
    inFlightRefresh = http
      .post<TokenPair>(`${environment.apiUrl}/auth/refresh`, { refreshToken })
      .pipe(
        tap((pair) => {
          localStorage.setItem('accessToken', pair.accessToken);
          localStorage.setItem('refreshToken', pair.refreshToken);
        }),
        finalize(() => {
          inFlightRefresh = null;
        }),
        shareReplay(1)
      );
  }
  return inFlightRefresh;
}

function clearSessionAndRedirect(injector: Injector, router: Router): void {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  injector.get(PortalSessionService).clearSession();
  void router.navigateByUrl('/admin/login');
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const http = inject(HttpClient);
  const router = inject(Router);
  const injector = inject(Injector);

  // Public auth calls (login, refresh, setup, Google) carry no token and must not be retried.
  if (
    !req.url.startsWith(environment.apiUrl) ||
    PUBLIC_AUTH_PATHS.some((path) => req.url.includes(path))
  ) {
    return next(req);
  }

  const send = (token: string | null) =>
    next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);

  const isLogout = req.url.includes(LOGOUT_PATH);
  const token = localStorage.getItem('accessToken');

  // No session yet: let the request through (the guards redirect to /admin/login).
  if (!token) {
    return send(null);
  }

  // Logout never triggers token refresh (we are tearing down the session).
  if (isLogout) {
    return send(isTokenExpired(token) ? null : token);
  }

  // Expired (or about to expire): refresh first, then send with the new access token.
  if (isTokenExpired(token)) {
    return refreshSession(http).pipe(
      switchMap((pair) => send(pair.accessToken)),
      catchError((error) => {
        clearSessionAndRedirect(injector, router);
        return throwError(() => error);
      })
    );
  }

  // Valid token: attach it, and refresh once on a 401 (revoked or rotated session).
  return send(token).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        const latestToken = localStorage.getItem('accessToken');
        if (latestToken && latestToken !== token && !isTokenExpired(latestToken)) {
          return send(latestToken);
        }
        return refreshSession(http).pipe(
          switchMap((pair) => send(pair.accessToken)),
          catchError((refreshError) => {
            clearSessionAndRedirect(injector, router);
            return throwError(() => refreshError);
          })
        );
      }
      return throwError(() => error);
    })
  );
};
