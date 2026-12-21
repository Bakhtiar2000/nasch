import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { validateEnvironment } from './common/env.validation';
import { HttpLoggerMiddleware } from './common/http-logger.middleware';
import { AppThrottlerGuard } from './common/throttle';
import { throttlerOptions } from './common/throttler-storage';
import { LibModule } from './lib/lib.module';
import { AuditModule } from './main/audit/audit.module';
import { AuthModule } from './main/auth/auth.module';
import { HealthModule } from './main/health/health.module';
import { LocationModule } from './main/location/location.module';
import { SettingModule } from './main/setting/setting.module';
import { TeamModule } from './main/team/team.module';
import { UploadModule } from './main/upload/upload.module';
import { UserModule } from './main/user/user.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        throttlerOptions(config.get<string>('REDIS_URL')),
    }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    PrismaModule,
    LibModule,
    AuthModule,
    AuditModule,
    SettingModule,
    LocationModule,
    TeamModule,
    UserModule,
    UploadModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(HttpLoggerMiddleware).forRoutes('*path');
  }
}
