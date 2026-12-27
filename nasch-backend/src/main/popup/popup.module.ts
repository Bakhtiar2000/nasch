import { Module } from '@nestjs/common';
import { PopupController } from './popup.controller';
import { PopupRepository } from './popup.repository';
import { PopupService } from './popup.service';

@Module({
  controllers: [PopupController],
  providers: [PopupService, PopupRepository],
})
export class PopupModule {}
