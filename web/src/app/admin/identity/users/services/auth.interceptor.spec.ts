import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment } from 'src/environments/environment';
import { PortalSessionService } from '../../services/portal-session.service';
import { authInterceptor } from './auth.interceptor';

function fakeJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.sig`;
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let session: PortalSessionService;
  let router: { navigateByUrl: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    router = { navigateByUrl: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        PortalSessionService,
        { provide: Router, useValue: router }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    session = TestBed.inject(PortalSessionService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('decodes base64url JWT payloads (- and _ chars) without unnecessarily refreshing', () => {
    const validToken = fakeJwt({ sub: 'u?>?_123', name: '>>>???___', exp: Math.floor(Date.now() / 1000) + 3600 });
    expect(validToken.includes('-') || validToken.includes('_')).toBe(true);
    localStorage.setItem('accessToken', validToken);
    localStorage.setItem('refreshToken', 'refresh-1');

    http.get(`${environment.apiUrl}/schools`).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/schools`);
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${validToken}`);
    req.flush({ data: [] });
  });

  it('proactively refreshes near-expiry tokens once for concurrent requests', () => {
    const expiredToken = fakeJwt({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 5 });
    const freshToken = fakeJwt({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 });
    localStorage.setItem('accessToken', expiredToken);
    localStorage.setItem('refreshToken', 'refresh-old');

    http.get(`${environment.apiUrl}/schools`).subscribe();
    http.get(`${environment.apiUrl}/users`).subscribe();

    const refreshReq = httpMock.expectOne(`${environment.apiUrl}/auth/refresh`);
    refreshReq.flush({ accessToken: freshToken, refreshToken: 'refresh-new' });

    const schoolsReq = httpMock.expectOne(`${environment.apiUrl}/schools`);
    const usersReq = httpMock.expectOne(`${environment.apiUrl}/users`);
    expect(schoolsReq.request.headers.get('Authorization')).toBe(`Bearer ${freshToken}`);
    expect(usersReq.request.headers.get('Authorization')).toBe(`Bearer ${freshToken}`);
    schoolsReq.flush({});
    usersReq.flush({});
  });

  it('clears PortalSessionService and redirects when refresh fails on 401', () => {
    const validToken = fakeJwt({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 });
    localStorage.setItem('accessToken', validToken);
    localStorage.setItem('refreshToken', 'refresh-old');
    session.setUser({
      id: 'u1',
      email: 'a@b.edu',
      fullName: 'A',
      role: 'PLATFORM_ADMIN',
      status: 'ACTIVE',
      permissions: ['schools:read'],
      schoolIds: [],
      isPlatformAdmin: true,
      assignments: []
    });

    let failed = false;
    http.get(`${environment.apiUrl}/schools`).subscribe({ error: () => (failed = true) });

    httpMock.expectOne(`${environment.apiUrl}/schools`).flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock
      .expectOne(`${environment.apiUrl}/auth/refresh`)
      .flush({}, { status: 401, statusText: 'Refresh revoked' });

    expect(failed).toBe(true);
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('refreshToken')).toBeNull();
    expect(session.user()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/login');
  });

  it('reuses an already-rotated token on a late 401 instead of refreshing twice', () => {
    const oldToken = fakeJwt({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 });
    const freshToken = fakeJwt({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 7200 });
    localStorage.setItem('accessToken', oldToken);
    localStorage.setItem('refreshToken', 'refresh-old');

    let done = false;
    http.get(`${environment.apiUrl}/schools`).subscribe(() => (done = true));
    const first = httpMock.expectOne(`${environment.apiUrl}/schools`);

    // Simulate another in-flight request having already updated localStorage with a rotated token.
    localStorage.setItem('accessToken', freshToken);
    first.flush({}, { status: 401, statusText: 'Unauthorized' });

    const retried = httpMock.expectOne(`${environment.apiUrl}/schools`);
    expect(retried.request.headers.get('Authorization')).toBe(`Bearer ${freshToken}`);
    retried.flush({});
    expect(done).toBe(true);
    httpMock.expectNone(`${environment.apiUrl}/auth/refresh`);
  });

  it('never refreshes on /auth/logout', () => {
    const expiredToken = fakeJwt({ sub: 'u1', exp: Math.floor(Date.now() / 1000) - 10 });
    localStorage.setItem('accessToken', expiredToken);
    localStorage.setItem('refreshToken', 'refresh-old');

    http.post(`${environment.apiUrl}/auth/logout`, {}).subscribe({ error: () => {} });
    const req = httpMock.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectNone(`${environment.apiUrl}/auth/refresh`);
  });
});
