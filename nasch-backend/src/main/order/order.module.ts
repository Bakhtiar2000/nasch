import { Module } from '@nestjs/common';
import { AuthModule } from 'src/main/auth/auth.module';
import { BlocklistModule } from 'src/main/blocklist/blocklist.module';
import { CapacityModule } from 'src/main/capacity/capacity.module';
import { CartModule } from 'src/main/cart/cart.module';
import { CouponModule } from 'src/main/coupon/coupon.module';
import { ShippingModule } from 'src/main/shipping/shipping.module';
import { OrderController } from './order.controller';
import { OrderRepository } from './order.repository';
import { OrderService } from './order.service';

@Module({
  imports: [
    AuthModule,
    BlocklistModule,
    CapacityModule,
    CartModule,
    CouponModule,
    ShippingModule,
  ],
  controllers: [OrderController],
  providers: [OrderService, OrderRepository],
  exports: [OrderService],
})
export class OrderModule {}
