import { Module } from '@nestjs/common';
import { CapacityModule } from 'src/main/capacity/capacity.module';
import { CategoryModule } from 'src/main/category/category.module';
import { DeliveryPromiseController } from './delivery-promise.controller';
import { DeliveryPromiseRepository } from './delivery-promise.repository';
import { DeliveryPromiseService } from './delivery-promise.service';

@Module({
  imports: [CapacityModule, CategoryModule],
  controllers: [DeliveryPromiseController],
  providers: [DeliveryPromiseService, DeliveryPromiseRepository],
})
export class DeliveryPromiseModule {}
