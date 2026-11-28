import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SystemService } from './system.service.js';

describe('SystemService - server and database health (platform only)', () => {
  let service: SystemService;
  let prisma: any;

  const healthy = { status: 'ok' as const, message: 'Database connection to MySQL 8 is healthy.', timestamp: '' };

  beforeEach(() => {
    prisma = {
      checkHealth: vi.fn().mockResolvedValue(healthy),
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        if (sql.includes('SHOW GLOBAL STATUS')) {
          return [
            { Variable_name: 'Uptime', Value: '578000' },
            { Variable_name: 'Threads_connected', Value: '4' },
            { Variable_name: 'Threads_running', Value: '1' },
          ];
        }
        if (sql.includes('max_connections')) return [{ Variable_name: 'max_connections', Value: '151' }];
        if (sql.includes('VERSION()')) {
          return [{ version: '8.0.44', name: 'rag_backend', hostname: 'db-01', port: '3306' }];
        }
        if (sql.includes('information_schema')) {
          return [{ bytes: 13_000_000, tables: 24, estimated_rows: 123_456 }];
        }
        return [];
      }),
      user: { count: vi.fn().mockResolvedValue(0) },
      school: { count: vi.fn().mockResolvedValue(0) },
      role: { count: vi.fn().mockResolvedValue(6) },
      group: { count: vi.fn().mockResolvedValue(5) },
      userAssignment: { count: vi.fn().mockResolvedValue(74) },
      document: { count: vi.fn().mockResolvedValue(41) },
      space: { count: vi.fn().mockResolvedValue(7) },
      auditEvent: { count: vi.fn().mockResolvedValue(982), findFirst: vi.fn().mockResolvedValue({ seq: 981n }) },
      session: { count: vi.fn().mockResolvedValue(12) },
    };
    prisma.user.count
      .mockResolvedValueOnce(128) // total
      .mockResolvedValueOnce(120) // active
      .mockResolvedValueOnce(6) // suspended
      .mockResolvedValueOnce(2); // invited
    prisma.school.count
      .mockResolvedValueOnce(3) // total
      .mockResolvedValueOnce(2) // active
      .mockResolvedValueOnce(1); // deactivated

    service = new SystemService(prisma);
  });

  it('reports the API process: version, uptime, memory in MB, cpu cores', async () => {
    const { server } = await service.getStatus();

    expect(server.status).toBe('ok');
    expect(server.nodeVersion).toBe(process.version);
    expect(server.pid).toBe(process.pid);
    expect(server.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(Date.parse(server.startedAt)).toBeLessThanOrEqual(Date.now());
    expect(server.memory.rssMb).toBeGreaterThan(0);
    expect(server.memory.heapTotalMb).toBeGreaterThan(0);
    expect(server.cpu.cores).toBeGreaterThan(0);
    // A Windows machine reports no load average; the field is null there, never NaN.
    expect(server.cpu.loadAverage1m === null || Number.isFinite(server.cpu.loadAverage1m)).toBe(true);
  });

  it('reports the database: version, schema, connections, size and latency', async () => {
    const { database } = await service.getStatus();

    expect(database).toMatchObject({
      status: 'ok',
      message: healthy.message,
      version: '8.0.44',
      name: 'rag_backend',
      hostname: 'db-01',
      port: 3306,
      uptimeSeconds: 578000,
      connections: 4,
      maxConnections: 151,
      threadsRunning: 1,
      tables: 24,
    });
    expect(database.sizeMb).toBeCloseTo(12.4, 1);
    expect(database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(database.checkedAt).toBeTruthy();
  });

  it('reports row counts of the main tables, with the last audit seq as a number', async () => {
    const { statistics } = await service.getStatus();

    expect(statistics).toMatchObject({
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
      // Prisma returns BigInt for `seq`; the payload must stay JSON-serialisable.
      auditLastSeq: 981,
      sessionsActive: 12,
    });
    expect(typeof statistics.auditLastSeq).toBe('number');
  });

  it('marks the database as down, and the server as degraded, when the probe fails', async () => {
    prisma.checkHealth.mockResolvedValueOnce({ status: 'error', message: 'connect ECONNREFUSED', timestamp: '' });

    const status = await service.getStatus();

    expect(status.database).toMatchObject({ status: 'error', message: 'connect ECONNREFUSED', version: null });
    expect(status.server.status).toBe('degraded');
  });

  it('degrades instead of failing when MySQL refuses SHOW GLOBAL STATUS or information_schema', async () => {
    prisma.$queryRawUnsafe.mockImplementation(async (sql: string) => {
      if (sql.includes('SHOW GLOBAL STATUS') || sql.includes('information_schema')) {
        throw new Error('Access denied');
      }
      if (sql.includes('max_connections')) return [{ Variable_name: 'max_connections', Value: '151' }];
      return [{ version: '8.0.44', name: 'rag_backend', hostname: 'db-01', port: '3306' }];
    });

    const { database } = await service.getStatus();

    expect(database.status).toBe('degraded');
    expect(database.version).toBe('8.0.44');
    expect(database.uptimeSeconds).toBeNull();
    expect(database.sizeMb).toBeNull();
  });

  it('counts an unreadable table as zero instead of failing the report', async () => {
    prisma.document.count.mockRejectedValueOnce(new Error('Table documents does not exist'));

    const { statistics } = await service.getStatus();

    expect(statistics.documents).toBe(0);
    expect(statistics.usersTotal).toBe(128);
  });

  it('excludes soft-deleted groups and documents and marks size/server probe failures as degraded', async () => {
    await service.getStatus();
    expect(prisma.group.count).toHaveBeenCalledWith({ where: { deletedAt: null } });
    expect(prisma.document.count).toHaveBeenCalledWith({
      where: { deletedAt: null, space: { deletedAt: null } },
    });

    prisma.$queryRawUnsafe.mockImplementation(async (sql: string) => {
      if (sql.includes('information_schema')) {
        throw new Error('Access denied');
      }
      if (sql.includes('SHOW GLOBAL STATUS')) {
        return [
          { Variable_name: 'Uptime', Value: '100' },
          { Variable_name: 'Threads_connected', Value: '1' },
          { Variable_name: 'Threads_running', Value: '1' },
        ];
      }
      if (sql.includes('max_connections')) return [{ Variable_name: 'max_connections', Value: '100' }];
      return [{ version: '8.0.44', name: 'rag_backend', hostname: 'db-01', port: '3306' }];
    });

    const { database } = await service.getStatus();
    expect(database.status).toBe('degraded');
    expect(database.sizeMb).toBeNull();
  });

  it('returns null for the last audit seq on an empty trail', async () => {
    prisma.auditEvent.findFirst.mockResolvedValueOnce(null);
    prisma.auditEvent.count.mockResolvedValueOnce(0);

    const { statistics } = await service.getStatus();

    expect(statistics.auditEvents).toBe(0);
    expect(statistics.auditLastSeq).toBeNull();
  });
});
