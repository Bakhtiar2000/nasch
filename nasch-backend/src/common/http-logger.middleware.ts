import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { recordRequest } from './metrics';
import { redactUrl } from './redact';

/**
 * One line per completed request: method, redacted path, status, duration.
 *
 * Deliberately **not** logged: request bodies, headers and cookies. A body log
 * on this API would capture passwords on `POST /auth/login`, reset tokens on
 * `PATCH /auth/reset-password` and the gateway payloads on the SSLCommerz
 * callbacks. There is no filter list that stays correct as endpoints are added,
 * so the rule is that bodies are never logged at all.
 *
 * The URL goes through `redactUrl` because one route carries a bearer token in
 * its path — see `redact.ts`.
 *
 * Logged on `finish`, so the status and duration are the real ones. The same
 * numbers feed the request metrics (`metrics.ts`), labelled by route pattern.
 */
@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const startedAt = process.hrtime.bigint();
    const { method, originalUrl } = req;

    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const { statusCode } = res;
      recordRequest(req, statusCode, ms / 1000);
      const length = res.getHeader('content-length') ?? '-';

      const line = `${method} ${redactUrl(originalUrl)} ${statusCode} ${ms.toFixed(1)}ms ${String(length)}b ${req.ip ?? '-'}`;

      if (statusCode >= 500) this.logger.error(line);
      else if (statusCode >= 400) this.logger.warn(line);
      else this.logger.log(line);
    });

    next();
  }
}
