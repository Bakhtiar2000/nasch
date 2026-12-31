import { Module } from '@nestjs/common';
import { OccasionController } from './occasion.controller';
import { OccasionRepository } from './occasion.repository';
import { OccasionService } from './occasion.service';

@Module({
  controllers: [OccasionController],
  providers: [OccasionService, OccasionRepository],
})
export class OccasionModule {}
