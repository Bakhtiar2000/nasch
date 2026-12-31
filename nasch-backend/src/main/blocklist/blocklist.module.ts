import { Module } from '@nestjs/common';
import { BlocklistController } from './blocklist.controller';
import { BlocklistRepository } from './blocklist.repository';
import { BlocklistService } from './blocklist.service';

@Module({
  controllers: [BlocklistController],
  providers: [BlocklistService, BlocklistRepository],
  exports: [BlocklistService],
})
export class BlocklistModule {}
