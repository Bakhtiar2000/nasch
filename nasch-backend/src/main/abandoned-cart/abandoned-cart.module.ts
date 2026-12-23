import { Module } from '@nestjs/common';
import { AbandonedCartController } from './abandoned-cart.controller';
import { AbandonedCartRepository } from './abandoned-cart.repository';
import { AbandonedCartService } from './abandoned-cart.service';

@Module({
  controllers: [AbandonedCartController],
  providers: [AbandonedCartService, AbandonedCartRepository],
})
export class AbandonedCartModule {}
