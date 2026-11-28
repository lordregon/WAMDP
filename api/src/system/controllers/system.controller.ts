import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../auth/decorators/auth.decorators.js';
import { SystemStatusEntity } from '../entities/system-status.entity.js';
import { SystemService } from '../services/system.service.js';

/**
 * Deployment health for the platform administrator (Section 4.5): "are the servers and the database
 * live, and how much data is in them?".
 *
 * Platform-only: `system:manage` is a platform-scoped permission, so no school-scoped role can reach it,
 * and nothing here is filtered by school — it describes the deployment, not a tenant.
 */
@ApiTags('System')
@ApiBearerAuth('bearer-jwt')
@ApiResponse({ status: 401, description: 'Missing, invalid or expired token' })
@ApiResponse({ status: 403, description: 'The caller is not a platform administrator' })
@Controller('system')
export class SystemController {
  constructor(private readonly system: SystemService) {}

  @Get('status')
  @RequirePermission('system:manage')
  @ApiOperation({
    summary: 'Server and database health with platform statistics (platform administrators only)',
    description:
      'Process uptime, version, memory and CPU of the API; MySQL version, uptime, connections, schema size ' +
      'and latency; and row counts of the main tables (users by status, schools, roles, groups, assignments, ' +
      'documents, spaces, audit events and active sessions). A part that cannot be read is reported as ' +
      '`null` and the database status drops to `degraded` instead of failing the request.',
  })
  @ApiResponse({ status: 200, description: 'Current health report', type: SystemStatusEntity })
  async getStatus(): Promise<SystemStatusEntity> {
    return this.system.getStatus();
  }
}
