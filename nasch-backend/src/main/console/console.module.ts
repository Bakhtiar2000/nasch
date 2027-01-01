import { Module } from '@nestjs/common';
import { ReportModule } from 'src/main/report/report.module';
import { ConsoleController } from './console.controller';
import { ConsoleRepository } from './console.repository';
import { ConsoleService } from './console.service';

@Module({
  imports: [ReportModule],
  controllers: [ConsoleController],
  providers: [ConsoleService, ConsoleRepository],
})
export class ConsoleModule {}
