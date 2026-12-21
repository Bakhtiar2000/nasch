import { Module } from '@nestjs/common';
import { ProductTypeController } from './product-type.controller';
import { ProductTypeRepository } from './product-type.repository';
import { ProductTypeService } from './product-type.service';

@Module({
  controllers: [ProductTypeController],
  providers: [ProductTypeService, ProductTypeRepository],
})
export class ProductTypeModule {}
