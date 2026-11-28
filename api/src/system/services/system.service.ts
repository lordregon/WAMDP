import { Injectable, Logger } from '@nestjs/common';
import { cpus, loadavg } from 'node:os';
import { PrismaService } from '../../database/prisma.service.js';
import {
  DatabaseStatusEntity,
  PlatformStatisticsEntity,
  ServerStatusEntity,
  SystemStatusEntity,
} from '../entities/system-status.entity.js';

/** Rounds to one decimal, so the payload stays readable in the UI. */
const toMb = (bytes: number): number => Math.round((bytes / 1024 / 1024) * 10) / 10;
const toSeconds = (value: number): number => Math.round(value * 10) / 10;

/** Row of `SHOW GLOBAL STATUS ...` / `SHOW VARIABLES ...`. */
interface StatusRow {
  Variable_name: string;
  Value: string;
}

interface ServerVariables {
  version: string;
  name: string | null;
  hostname: string | null;
  port: number | null;
}

/**
 * Server and database health for the platform administrator (Section 4.5).
 *
 * Read-only: it probes the process and the database, then reports row counts of the main tables. The
 * database probe is deliberately tolerant — a missing MySQL privilege on `information_schema` or
 * `SHOW GLOBAL STATUS` degrades one field instead of failing the report, because the page answers
 * "is the platform alive?" and a partial answer is still useful.
 */
@Injectable()
export class SystemService {
  private readonly logger = new Logger(SystemService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getStatus(): Promise<SystemStatusEntity> {
    const [database, statistics] = await Promise.all([this.readDatabase(), this.readStatistics()]);
    return new SystemStatusEntity({
      generatedAt: new Date().toISOString(),
      server: this.readServer(database.status),
      database,
      statistics,
    });
  }

  private readServer(databaseStatus: DatabaseStatusEntity['status']): ServerStatusEntity {
    const memory = process.memoryUsage();
    const usage = process.cpuUsage();
    const loads = loadavg();
    const uptimeSeconds = Math.floor(process.uptime());

    return new ServerStatusEntity({
      status: databaseStatus === 'error' ? 'degraded' : 'ok',
      environment: process.env.NODE_ENV ?? 'development',
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      pid: process.pid,
      uptimeSeconds,
      startedAt: new Date(Date.now() - uptimeSeconds * 1000).toISOString(),
      memory: {
        rssMb: toMb(memory.rss),
        heapUsedMb: toMb(memory.heapUsed),
        heapTotalMb: toMb(memory.heapTotal),
        externalMb: toMb(memory.external),
      },
      cpu: {
        cores: cpus().length,
        // `loadavg()` reports zeros on Windows, which does not provide it.
        loadAverage1m: loads[0] || null,
        loadAverage5m: loads[1] || null,
        loadAverage15m: loads[2] || null,
        processUserSeconds: toSeconds(usage.user / 1_000_000),
        processSystemSeconds: toSeconds(usage.system / 1_000_000),
      },
    });
  }

  private async readDatabase(): Promise<DatabaseStatusEntity> {
    const checkedAt = new Date().toISOString();
    const startedProbe = Date.now();
    const health = await this.prisma.checkHealth();
    const latencyMs = Date.now() - startedProbe;

    if (health.status === 'error') {
      return new DatabaseStatusEntity({
        status: 'error',
        message: health.message,
        latencyMs,
        version: null,
        name: null,
        hostname: null,
        port: null,
        uptimeSeconds: null,
        connections: null,
        maxConnections: null,
        threadsRunning: null,
        sizeMb: null,
        tables: null,
        estimatedRows: null,
        checkedAt,
      });
    }

    const [activity, size, server] = await Promise.all([
      this.readActivity(),
      this.readSize(),
      this.readServerVariables(),
    ]);

    const isDegraded = activity === null || size === null || server === null;
    const degradedParts: string[] = [];
    if (activity === null) degradedParts.push('server status variables');
    if (size === null) degradedParts.push('schema size metadata');
    if (server === null) degradedParts.push('server version variables');

    return new DatabaseStatusEntity({
      status: isDegraded ? 'degraded' : 'ok',
      message: isDegraded ? `Connected; ${degradedParts.join(', ')} not readable.` : health.message,
      latencyMs,
      version: server?.version ?? null,
      name: server?.name ?? null,
      hostname: server?.hostname ?? null,
      port: server?.port ?? null,
      uptimeSeconds: activity?.uptimeSeconds ?? null,
      connections: activity?.connections ?? null,
      maxConnections: activity?.maxConnections ?? null,
      threadsRunning: activity?.threadsRunning ?? null,
      sizeMb: size?.sizeMb ?? null,
      tables: size?.tables ?? null,
      estimatedRows: size?.estimatedRows ?? null,
      checkedAt,
    });
  }

  /** Uptime, open connections and running queries (`SHOW GLOBAL STATUS`); `null` when not readable. */
  private async readActivity(): Promise<{
    uptimeSeconds: number | null;
    connections: number | null;
    maxConnections: number | null;
    threadsRunning: number | null;
  } | null> {
    try {
      const statusRows = await this.prisma.$queryRawUnsafe<StatusRow[]>(
        "SHOW GLOBAL STATUS WHERE Variable_name IN ('Uptime', 'Threads_connected', 'Threads_running')",
      );
      const maxRows = await this.prisma.$queryRawUnsafe<StatusRow[]>("SHOW VARIABLES LIKE 'max_connections'");
      const variables = new Map(statusRows.map((row) => [row.Variable_name, row.Value]));
      const maxConnections = maxRows[0] ? Number(maxRows[0].Value) : null;

      const numeric = (name: string): number | null => {
        const raw = variables.get(name);
        if (raw === undefined) return null;
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      };

      return {
        uptimeSeconds: numeric('Uptime'),
        connections: numeric('Threads_connected'),
        maxConnections: Number.isFinite(maxConnections) ? maxConnections : null,
        threadsRunning: numeric('Threads_running'),
      };
    } catch (error) {
      this.logger.warn(`SHOW GLOBAL STATUS is not readable: ${(error as Error).message}`);
      return null;
    }
  }

  /** Version, schema, host and port of the MySQL server. */
  private async readServerVariables(): Promise<ServerVariables | null> {
    try {
      const rows = await this.prisma.$queryRawUnsafe<
        Array<{ version: string; name: string | null; hostname: string | null; port: number | string | null }>
      >('SELECT VERSION() AS version, DATABASE() AS name, @@hostname AS hostname, @@port AS port');
      const row = rows[0];
      if (!row) return null;
      const port = row.port === null ? null : Number(row.port);
      return {
        version: row.version,
        name: row.name ?? null,
        hostname: row.hostname ?? null,
        port: Number.isFinite(port) ? port : null,
      };
    } catch (error) {
      this.logger.warn(`Server variables are not readable: ${(error as Error).message}`);
      return null;
    }
  }

  /** Data + index size, table count and estimated rows of the current schema. */
  private async readSize(): Promise<{ sizeMb: number; tables: number; estimatedRows: number } | null> {
    try {
      const rows = await this.prisma.$queryRawUnsafe<
        Array<{ bytes: bigint | number | null; tables: bigint | number | null; estimated_rows: bigint | number | null }>
      >(
        'SELECT COALESCE(SUM(data_length + index_length), 0) AS bytes, COUNT(*) AS tables, ' +
          'COALESCE(SUM(table_rows), 0) AS estimated_rows ' +
          'FROM information_schema.TABLES WHERE table_schema = DATABASE()',
      );
      const row = rows[0];
      if (!row) return null;
      return {
        sizeMb: Math.round((Number(row.bytes ?? 0) / 1024 / 1024) * 10) / 10,
        tables: Number(row.tables ?? 0),
        estimatedRows: Number(row.estimated_rows ?? 0),
      };
    } catch (error) {
      this.logger.warn(`Schema size is not readable: ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Row counts of the main tables. Each count is independent: a failing one (a schema mid-migration,
   * for instance) reports `0` instead of taking the whole report down.
   */
  private async readStatistics(): Promise<PlatformStatisticsEntity> {
    const count = async (read: () => Promise<number>): Promise<number> => {
      try {
        return await read();
      } catch (error) {
        this.logger.warn(`A count is not readable: ${(error as Error).message}`);
        return 0;
      }
    };

    const [
      usersTotal,
      usersActive,
      usersSuspended,
      usersInvited,
      schoolsTotal,
      schoolsActive,
      schoolsDeactivated,
      roles,
      groups,
      assignmentsActive,
      documents,
      spaces,
      auditEvents,
      sessionsActive,
      auditLastSeq,
    ] = await Promise.all([
      count(() => this.prisma.user.count()),
      count(() => this.prisma.user.count({ where: { status: 'ACTIVE' } })),
      count(() => this.prisma.user.count({ where: { status: 'SUSPENDED' } })),
      count(() => this.prisma.user.count({ where: { status: 'INVITED' } })),
      count(() => this.prisma.school.count()),
      count(() => this.prisma.school.count({ where: { status: 'active' } })),
      count(() => this.prisma.school.count({ where: { status: 'deactivated' } })),
      count(() => this.prisma.role.count()),
      count(() => this.prisma.group.count({ where: { deletedAt: null } })),
      count(() => this.prisma.userAssignment.count({ where: { deletedAt: null } })),
      count(() => this.prisma.document.count({ where: { deletedAt: null, space: { deletedAt: null } } })),
      count(() => this.prisma.space.count({ where: { deletedAt: null } })),
      count(() => this.prisma.auditEvent.count()),
      count(() => this.prisma.session.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } })),
      count(async () => this.readLastAuditSeq()),
    ]);

    return new PlatformStatisticsEntity({
      usersTotal,
      usersActive,
      usersSuspended,
      usersInvited,
      schoolsTotal,
      schoolsActive,
      schoolsDeactivated,
      roles,
      groups,
      assignmentsActive,
      documents,
      spaces,
      auditEvents,
      auditLastSeq: auditLastSeq === 0 ? null : auditLastSeq,
      sessionsActive,
    });
  }

  /** `audit_events.seq` of the newest row (`null` when the trail is empty), as a plain number. */
  private async readLastAuditSeq(): Promise<number> {
    const newest = await this.prisma.auditEvent.findFirst({ orderBy: { seq: 'desc' }, select: { seq: true } });
    return newest ? Number(newest.seq) : 0;
  }
}
