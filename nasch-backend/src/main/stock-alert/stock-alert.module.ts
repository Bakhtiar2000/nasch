import { Module } from '@nestjs/common';
import { StockAlertController } from './stock-alert.controller';
import { StockAlertRepository } from './stock-alert.repository';
import { StockAlertService } from './stock-alert.service';

@Module({
  controllers: [StockAlertController],
  providers: [StockAlertService, StockAlertRepository],
  exports: [StockAlertService],
})
export class StockAlertModule {}
