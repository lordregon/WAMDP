import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { SystemStatus } from '../models/system-status.model';

/**
 * Deployment health for the platform administrator (`GET /system/status`).
 *
 * The endpoint needs `system:manage`, a platform-scoped permission: a school administrator gets 403 even
 * if the page were reached by URL, which is the second line of defence behind the route guard.
 */
@Injectable({
  providedIn: 'root'
})
export class SystemStatusService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getStatus(): Observable<SystemStatus> {
    return this.http
      .get<SystemStatus>(`${this.apiUrl}/system/status`)
      .pipe(catchError((error) => throwError(() => error)));
  }

  extractErrorMessage(error: unknown, fallback = 'Could not read the system status.'): string {
    if (error instanceof HttpErrorResponse) {
      if (error.error && typeof error.error === 'object') {
        const body = error.error as { message?: string | string[] };
        if (Array.isArray(body.message)) return body.message.join('. ');
        if (typeof body.message === 'string') return body.message;
      }
      if (error.status === 401) return 'Authentication required. Please sign in again.';
      if (error.status === 403) return 'Only a platform administrator can see the system status.';
      if (error.status === 0) return 'The API is unreachable, so nothing can be reported right now.';
    }
    return fallback;
  }
}
