import { Module } from '@nestjs/common';
import { JourneyController } from './journey.controller';
import { JourneyRepository } from './journey.repository';
import { JourneyService } from './journey.service';

/** Coco's facts about a visitor (D-117). AnalyticsService is global. */
@Module({
  controllers: [JourneyController],
  providers: [JourneyService, JourneyRepository],
})
export class JourneyModule {}
