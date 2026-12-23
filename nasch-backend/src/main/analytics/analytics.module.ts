import { Global, Module } from '@nestjs/common';
import { AnalyticsRetentionScheduler } from './analytics-retention.scheduler';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsRepository } from './analytics.repository';
import { AnalyticsService } from './analytics.service';

@Global()
@Module({
  controllers: [AnalyticsController],
  providers: [
    AnalyticsService,
    AnalyticsRepository,
    AnalyticsRetentionScheduler,
  ],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
