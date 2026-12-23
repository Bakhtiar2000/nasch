import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { RevalidationInterceptor } from './revalidation.interceptor';
import { RevalidationService } from './revalidation.service';

@Module({
  providers: [
    RevalidationService,
    { provide: APP_INTERCEPTOR, useClass: RevalidationInterceptor },
  ],
  exports: [RevalidationService],
})
export class RevalidationModule {}
