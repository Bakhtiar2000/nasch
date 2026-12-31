import { Module } from '@nestjs/common';
import { CategoryModule } from 'src/main/category/category.module';
import { ContentModule } from 'src/main/content/content.module';
import { ProductController } from './product.controller';
import { ProductRepository } from './product.repository';
import { ProductService } from './product.service';

@Module({
  imports: [CategoryModule, ContentModule],
  controllers: [ProductController],
  providers: [ProductService, ProductRepository],
  exports: [ProductService],
})
export class ProductModule {}
