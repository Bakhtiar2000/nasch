import { Module } from '@nestjs/common';
import {
  PublicShippingController,
  ShippingController,
} from './shipping.controller';
import { ShippingRepository } from './shipping.repository';
import { ShippingService } from './shipping.service';

@Module({
  controllers: [PublicShippingController, ShippingController],
  providers: [ShippingService, ShippingRepository],
  exports: [ShippingService],
})
export class ShippingModule {}
