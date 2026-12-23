import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

const digest = (v: string) => createHash('sha256').update(v).digest();

/**
 * `/metrics` is for the monitoring system, not for people: it needs
 * `Authorization: Bearer <METRICS_TOKEN>`. Without `METRICS_TOKEN` the route
 * does not exist, and a wrong or missing token gets the same 404, so the
 * endpoint is invisible to anyone without the token. Compared as SHA-256
 * digests in constant time, so the answer time says nothing about the token.
 */
@Injectable()
export class MetricsTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('METRICS_TOKEN')?.trim();
    const header = context
      .switchToHttp()
      .getRequest<Request>()
      .header('authorization');
    const given = /^Bearer (.+)$/.exec(header ?? '')?.[1];
    if (
      !expected ||
      !given ||
      !timingSafeEqual(digest(given), digest(expected))
    )
      throw new NotFoundException();
    return true;
  }
}
