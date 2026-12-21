import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { AuditRepository } from './audit.repository';
import { AuditInterceptor } from './audit.interceptor';
import { AuditRetentionScheduler } from './audit-retention.scheduler';

/**
 * The shop's audit log (Module 19). Global, because every module that records
 * an event explicitly needs `AuditService`, and the interceptor is registered
 * for every route.
 */
@Global()
@Module({
  controllers: [AuditController],
  providers: [
    AuditService,
    AuditRepository,
    AuditRetentionScheduler,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [AuditService],
})
export class AuditModule {}
