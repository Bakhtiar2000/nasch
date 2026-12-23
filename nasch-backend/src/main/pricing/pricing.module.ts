import { Global, Module } from '@nestjs/common';
import { PricingRepository } from './pricing.repository';
import { PricingService } from './pricing.service';

@Global()
@Module({
  providers: [PricingService, PricingRepository],
  exports: [PricingService],
})
export class PricingModule {}
