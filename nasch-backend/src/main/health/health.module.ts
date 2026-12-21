import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { HealthRepository } from './health.repository';

// No `AuthModule`: these endpoints are deliberately unauthenticated, because a
// monitor has no credentials and a health check that needs a token is a health
// check nobody points anything at. They disclose only uptime and whether the
// database answered.
@Module({
  controllers: [HealthController],
  providers: [HealthService, HealthRepository],
})
export class HealthModule {}
