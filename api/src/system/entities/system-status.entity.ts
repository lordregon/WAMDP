import { ApiProperty } from '@nestjs/swagger';

export class ServerMemoryEntity {
  @ApiProperty({ example: 148.2, description: 'Resident set size (MB)' })
  rssMb: number;

  @ApiProperty({ example: 42.7, description: 'Heap in use (MB)' })
  heapUsedMb: number;

  @ApiProperty({ example: 96.4, description: 'Heap reserved by V8 (MB)' })
  heapTotalMb: number;

  @ApiProperty({ example: 3.1, description: 'Memory used by C++ objects bound to JS (MB)' })
  externalMb: number;

  constructor(partial: Partial<ServerMemoryEntity>) {
    Object.assign(this, partial);
  }
}

export class ServerCpuEntity {
  @ApiProperty({ example: 8, description: 'Logical CPU cores available to the process' })
  cores: number;

  @ApiProperty({ example: 0.42, description: '1-minute load average (null on Windows)' })
  loadAverage1m: number | null;

  @ApiProperty({ example: 0.51 })
  loadAverage5m: number | null;

  @ApiProperty({ example: 0.63 })
  loadAverage15m: number | null;

  @ApiProperty({ example: 12.4, description: 'CPU time used by the process in user mode (seconds)' })
  processUserSeconds: number;

  @ApiProperty({ example: 3.8, description: 'CPU time used by the process in system mode (seconds)' })
  processSystemSeconds: number;

  constructor(partial: Partial<ServerCpuEntity>) {
    Object.assign(this, partial);
  }
}

export class ServerStatusEntity {
  @ApiProperty({ example: 'ok', enum: ['ok', 'degraded'], description: 'API process state' })
  status: 'ok' | 'degraded';

  @ApiProperty({ example: 'production', description: 'NODE_ENV of the running API' })
  environment: string;

  @ApiProperty({ example: 'v22.14.0', description: 'Node.js version' })
  nodeVersion: string;

  @ApiProperty({ example: 'win32', description: 'Operating system (process.platform)' })
  platform: string;

  @ApiProperty({ example: 'x64', description: 'CPU architecture' })
  arch: string;

  @ApiProperty({ example: 21420, description: 'Process id' })
  pid: number;

  @ApiProperty({ example: 3605, description: 'Seconds the API process has been running' })
  uptimeSeconds: number;

  @ApiProperty({ example: '2026-11-28T18:00:00.000Z', description: 'When the API process started' })
  startedAt: string;

  @ApiProperty({ type: ServerMemoryEntity })
  memory: ServerMemoryEntity;

  @ApiProperty({ type: ServerCpuEntity })
  cpu: ServerCpuEntity;

  constructor(partial: Partial<ServerStatusEntity>) {
    Object.assign(this, partial);
  }
}

export class DatabaseStatusEntity {
  @ApiProperty({ example: 'ok', enum: ['ok', 'degraded', 'error'], description: 'Connection state' })
  status: 'ok' | 'degraded' | 'error';

  @ApiProperty({ example: 'Database connection to MySQL 8 is healthy.' })
  message: string;

  @ApiProperty({ example: 3, description: 'Round-trip of the status probe (ms)' })
  latencyMs: number;

  @ApiProperty({ example: '8.0.44', nullable: true, description: 'MySQL server version' })
  version: string | null;

  @ApiProperty({ example: 'rag_backend', nullable: true, description: 'Current schema' })
  name: string | null;

  @ApiProperty({ example: 'db-host-01', nullable: true, description: 'MySQL hostname (@@hostname)' })
  hostname: string | null;

  @ApiProperty({ example: 3306, nullable: true, description: 'MySQL port (@@port)' })
  port: number | null;

  @ApiProperty({ example: 578000, nullable: true, description: 'MySQL server uptime in seconds' })
  uptimeSeconds: number | null;

  @ApiProperty({ example: 4, nullable: true, description: 'Threads connected (open connections)' })
  connections: number | null;

  @ApiProperty({ example: 151, nullable: true, description: 'max_connections of the server' })
  maxConnections: number | null;

  @ApiProperty({ example: 1, nullable: true, description: 'Threads running (active queries)' })
  threadsRunning: number | null;

  @ApiProperty({ example: 12.4, nullable: true, description: 'Data + index size of this schema (MB)' })
  sizeMb: number | null;

  @ApiProperty({ example: 24, nullable: true, description: 'Tables in this schema' })
  tables: number | null;

  @ApiProperty({ example: 123456, nullable: true, description: 'Rows reported by information_schema (estimate)' })
  estimatedRows: number | null;

  @ApiProperty({ example: '2026-11-28T19:00:00.000Z' })
  checkedAt: string;

  constructor(partial: Partial<DatabaseStatusEntity>) {
    Object.assign(this, partial);
  }
}

export class PlatformStatisticsEntity {
  @ApiProperty({ example: 128 })
  usersTotal: number;

  @ApiProperty({ example: 120 })
  usersActive: number;

  @ApiProperty({ example: 6 })
  usersSuspended: number;

  @ApiProperty({ example: 2 })
  usersInvited: number;

  @ApiProperty({ example: 3 })
  schoolsTotal: number;

  @ApiProperty({ example: 2 })
  schoolsActive: number;

  @ApiProperty({ example: 1 })
  schoolsDeactivated: number;

  @ApiProperty({ example: 6 })
  roles: number;

  @ApiProperty({ example: 5 })
  groups: number;

  @ApiProperty({ example: 74, description: 'Active (not soft-deleted) assignments' })
  assignmentsActive: number;

  @ApiProperty({ example: 41 })
  documents: number;

  @ApiProperty({ example: 7 })
  spaces: number;

  @ApiProperty({ example: 982, description: 'Rows in the audit trail' })
  auditEvents: number;

  @ApiProperty({ example: 981, description: 'Sequence number of the newest audit row (null when empty)' })
  auditLastSeq: number | null;

  @ApiProperty({ example: 12, description: 'Sessions that have not expired' })
  sessionsActive: number;

  constructor(partial: Partial<PlatformStatisticsEntity>) {
    Object.assign(this, partial);
  }
}

/**
 * Server and database health for the platform administrator (Section 4.5, platform-only).
 *
 * Everything here is operational data about the deployment, not about a school, so the endpoint is
 * restricted to `system:manage` and never scoped to a school.
 */
export class SystemStatusEntity {
  @ApiProperty({ example: '2026-11-28T19:00:00.000Z', description: 'When this report was produced' })
  generatedAt: string;

  @ApiProperty({ type: ServerStatusEntity })
  server: ServerStatusEntity;

  @ApiProperty({ type: DatabaseStatusEntity })
  database: DatabaseStatusEntity;

  @ApiProperty({ type: PlatformStatisticsEntity })
  statistics: PlatformStatisticsEntity;

  constructor(partial: Partial<SystemStatusEntity>) {
    Object.assign(this, partial);
  }
}
