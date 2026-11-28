import { Module } from '@nestjs/common';
import { SystemController } from './controllers/system.controller.js';
import { SystemService } from './services/system.service.js';

/** Platform-only system status (server + database health and statistics, Section 4.5). */
@Module({
  controllers: [SystemController],
  providers: [SystemService],
})
export class SystemModule {}
