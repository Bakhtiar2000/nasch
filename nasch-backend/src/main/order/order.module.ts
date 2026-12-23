import { Module } from '@nestjs/common';
import { CapacityModule } from 'src/main/capacity/capacity.module';
import { CartModule } from 'src/main/cart/cart.module';
import { CouponModule } from 'src/main/coupon/coupon.module';
import { ShippingModule } from 'src/main/shipping/shipping.module';
import { OrderController } from './order.controller';
import { OrderRepository } from './order.repository';
import { OrderService } from './order.service';

@Module({
  imports: [CapacityModule, CartModule, CouponModule, ShippingModule],
  controllers: [OrderController],
  providers: [OrderService, OrderRepository],
})
export class OrderModule {}
