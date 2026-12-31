import { Global, Module } from '@nestjs/common';
import { BotCheckController } from './bot-check.controller';
import { BotCheckGuard } from './bot-check.guard';
import { BotCheckService } from './bot-check.service';

/** Global: any public form route may use `BotCheckGuard` (D-93). */
@Global()
@Module({
  controllers: [BotCheckController],
  providers: [BotCheckService, BotCheckGuard],
  exports: [BotCheckService, BotCheckGuard],
})
export class BotCheckModule {}
