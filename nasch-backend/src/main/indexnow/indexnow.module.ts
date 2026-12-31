import { Module } from '@nestjs/common';
import { IndexNowRepository } from './indexnow.repository';
import { IndexNowScheduler } from './indexnow.scheduler';
import { IndexNowService } from './indexnow.service';

@Module({
  providers: [IndexNowRepository, IndexNowService, IndexNowScheduler],
})
export class IndexNowModule {}
