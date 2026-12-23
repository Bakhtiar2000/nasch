import { Global, Module } from '@nestjs/common';
import { NotificationController } from './notification.controller';
import { NotificationRepository } from './notification.repository';
import { NotificationRetentionScheduler } from './notification-retention.scheduler';
import { NotificationService } from './notification.service';

@Global()
@Module({
  controllers: [NotificationController],
  providers: [
    NotificationService,
    NotificationRepository,
    NotificationRetentionScheduler,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
