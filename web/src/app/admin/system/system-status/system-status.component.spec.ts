import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PortalSessionService } from '../../identity/services/portal-session.service';
import { SystemStatus } from '../models/system-status.model';
import { SystemStatusService } from '../services/system-status.service';
import { SystemStatusComponent } from './system-status.component';

describe('SystemStatusComponent (#54)', () => {
  let component: SystemStatusComponent;
  let fixture: ComponentFixture<SystemStatusComponent>;
  let mockService: any;
  let session: PortalSessionService;

  const status: SystemStatus = {
    generatedAt: '2026-11-28T19:00:00.000Z',
    server: {
      status: 'ok',
      environment: 'development',
      nodeVersion: 'v22.14.0',
      platform: 'win32',
      arch: 'x64',
      pid: 4242,
      uptimeSeconds: 3661,
      startedAt: '2026-11-28T17:59:00.000Z',
      memory: { rssMb: 148.2, heapUsedMb: 42.7, heapTotalMb: 96.4, externalMb: 3.1 },
      cpu: {
        cores: 8,
        loadAverage1m: null,
        loadAverage5m: null,
        loadAverage15m: null,
        processUserSeconds: 12.4,
        processSystemSeconds: 3.8
      }
    },
    database: {
      status: 'ok',
      message: 'Database connection to MySQL 8 is healthy.',
      latencyMs: 3,
      version: '8.0.44',
      name: 'rag_backend',
      hostname: 'db-01',
      port: 3306,
      uptimeSeconds: 578000,
      connections: 4,
      maxConnections: 151,
      threadsRunning: 1,
      sizeMb: 12.4,
      tables: 24,
      estimatedRows: 123456,
      checkedAt: '2026-11-28T19:00:00.000Z'
    },
    statistics: {
      usersTotal: 128,
      usersActive: 120,
      usersSuspended: 6,
      usersInvited: 2,
      schoolsTotal: 3,
      schoolsActive: 2,
      schoolsDeactivated: 1,
      roles: 6,
      groups: 5,
      assignmentsActive: 74,
      documents: 41,
      spaces: 7,
      auditEvents: 982,
      auditLastSeq: 981,
      sessionsActive: 12
    }
  };

  beforeEach(async () => {
    localStorage.clear();
    mockService = {
      getStatus: vi.fn().mockReturnValue(of(status)),
      extractErrorMessage: vi.fn().mockReturnValue('Only a platform administrator can see the system status.')
    };

    await TestBed.configureTestingModule({
      imports: [SystemStatusComponent],
      providers: [provideRouter([]), PortalSessionService, { provide: SystemStatusService, useValue: mockService }]
    }).compileComponents();

    session = TestBed.inject(PortalSessionService);
    fixture = TestBed.createComponent(SystemStatusComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('loads the report and exposes both live flags', () => {
    fixture.detectChanges();

    expect(mockService.getStatus).toHaveBeenCalled();
    expect(component.status()?.statistics.usersTotal).toBe(128);
    expect(component.serverLive()).toBe(true);
    expect(component.databaseLive()).toBe(true);
    expect(component.lastUpdated()).toBeTruthy();
    expect(component.isLoading()).toBe(false);
  });

  it('formats uptime in days/hours/minutes, and seconds under a minute', () => {
    expect(component.formatUptime(3661)).toBe('1 h 1 min');
    expect(component.formatUptime(90_000)).toBe('1 d 1 h');
    expect(component.formatUptime(42)).toBe('42 s');
    expect(component.formatUptime(0)).toBe('0 s');
  });

  it('computes the heap and connection bars without exceeding 100%', () => {
    fixture.detectChanges();

    expect(component.heapShare()).toBe(Math.round((42.7 / 96.4) * 100));
    expect(component.connectionShare()).toBe(Math.round((4 / 151) * 100));
  });

  it('keeps the page usable when the API answers 403', () => {
    mockService.getStatus.mockReturnValueOnce(throwError(() => ({ status: 403 })));

    fixture.detectChanges();

    expect(component.status()).toBeNull();
    expect(component.errorMessage()).toBe('Only a platform administrator can see the system status.');
    expect(component.isLoading()).toBe(false);
  });

  it('shows the degraded state without pretending the database is live', () => {
    mockService.getStatus.mockReturnValueOnce(
      of({
        ...status,
        server: { ...status.server, status: 'degraded' as const },
        database: { ...status.database, status: 'degraded' as const, version: null }
      })
    );

    fixture.detectChanges();

    expect(component.serverLive()).toBe(false);
    expect(component.databaseLive()).toBe(false);
    // 578 000 s = 6 d 16 h 33 min.
    expect(component.databaseUptime()).toBe('6 d 16 h 33 min');
  });

  it('shows the signed-in platform administrator, and toggles auto refresh off', () => {
    session.setUser({
      id: 'pa-1',
      email: 'admin@wamdp.platform',
      fullName: 'Platform Admin',
      status: 'ACTIVE',
      role: 'PLATFORM_ADMIN',
      permissions: ['system:manage'],
      schoolIds: [],
      isPlatformAdmin: true,
      assignments: []
    });

    fixture.detectChanges();

    expect(component.isPlatformAdmin()).toBe(true);
    expect(component.autoRefresh()).toBe(true);

    component.toggleAutoRefresh();
    expect(component.autoRefresh()).toBe(false);
  });

  it('refreshes on demand without going back to the loading state', () => {
    fixture.detectChanges();
    mockService.getStatus.mockClear();

    component.refresh();

    expect(mockService.getStatus).toHaveBeenCalledTimes(1);
    expect(component.isLoading()).toBe(false);
  });
});
