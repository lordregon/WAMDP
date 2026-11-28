import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

/** `POST /auth/refresh` answers the same TokenPairEntity as the login endpoints. */
interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** One refresh at a time: parallel 401s share it instead of rotating the token twice. */
let inFlightRefresh: Observable<TokenPair> | null = null;

function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const payload = JSON.parse(atob(parts[1]));
    if (!payload.exp) return false;
    // Consider expired if it expires within the next 30 seconds
    return payload.exp * 1000 <= Date.now() + 30000;
  } catch {
    return true;
  }
}

/** URLs that must never be retried with a token (they are how a session is obtained). */
const PUBLIC_AUTH_PATHS = ['/auth/admin/login', '/auth/google', '/auth/refresh', '/auth/password/setup'];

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
          inFlightRefresh = null;
        }),
        catchError((error) => {
          inFlightRefresh = null;
          return throwError(() => error);
        }),
        shareReplay(1)
      );
  }
  return inFlightRefresh;
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const http = inject(HttpClient);
  const router = inject(Router);

  // Public auth calls (login, refresh, setup, Google) carry no token and must not be retried.
  if (
    !req.url.startsWith(environment.apiUrl) ||
    PUBLIC_AUTH_PATHS.some((path) => req.url.includes(path))
  ) {
    return next(req);
  }

  const send = (token: string | null) =>
    next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);

  const token = localStorage.getItem('accessToken');

  // No session yet: let the request through (the guards redirect to /admin/login).
  if (!token) {
    return send(null);
  }

  // Expired (or about to expire): refresh first, then send with the new access token.
  if (isTokenExpired(token)) {
    return refreshSession(http).pipe(
      switchMap((pair) => send(pair.accessToken)),
      catchError((error) => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        void router.navigateByUrl('/admin/login');
        return throwError(() => error);
      })
    );
  }

  // Valid token: attach it, and refresh once on a 401 (revoked or rotated session).
  return send(token).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        return refreshSession(http).pipe(
          switchMap((pair) => send(pair.accessToken)),
          catchError((refreshError) => {
            localStorage.removeItem('accessToken');
            localStorage.removeItem('refreshToken');
            void router.navigateByUrl('/admin/login');
            return throwError(() => refreshError);
          })
        );
      }
      return throwError(() => error);
    })
  );
};
