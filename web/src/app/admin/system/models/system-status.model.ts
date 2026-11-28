/** Server + database health for the platform administrator (`GET /system/status`). */
export interface ServerMemory {
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  externalMb: number;
}

export interface ServerCpu {
  cores: number;
  loadAverage1m: number | null;
  loadAverage5m: number | null;
  loadAverage15m: number | null;
  processUserSeconds: number;
  processSystemSeconds: number;
}

export interface ServerStatus {
  status: 'ok' | 'degraded';
  environment: string;
  nodeVersion: string;
  platform: string;
  arch: string;
  pid: number;
  uptimeSeconds: number;
  startedAt: string;
  memory: ServerMemory;
  cpu: ServerCpu;
}

export interface DatabaseStatus {
  status: 'ok' | 'degraded' | 'error';
  message: string;
  latencyMs: number;
  version: string | null;
  name: string | null;
  hostname: string | null;
  port: number | null;
  uptimeSeconds: number | null;
  connections: number | null;
  maxConnections: number | null;
  threadsRunning: number | null;
  sizeMb: number | null;
  tables: number | null;
  estimatedRows: number | null;
  checkedAt: string;
}

export interface PlatformStatistics {
  usersTotal: number;
  usersActive: number;
  usersSuspended: number;
  usersInvited: number;
  schoolsTotal: number;
  schoolsActive: number;
  schoolsDeactivated: number;
  roles: number;
  groups: number;
  assignmentsActive: number;
  documents: number;
  spaces: number;
  auditEvents: number;
  auditLastSeq: number | null;
  sessionsActive: number;
}

export interface SystemStatus {
  generatedAt: string;
  server: ServerStatus;
  database: DatabaseStatus;
  statistics: PlatformStatistics;
}
