import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { Counter, Gauge } from 'prom-client';
import { registry } from './metrics';

export const DEFAULT_MAX_IN_FLIGHT = 100;
/** Writes (an order, a payment callback) get this much more room than reads. */
const WRITE_HEADROOM = 1.25;
/**
 * Visit statistics and page-speed samples are turned away first, before a
 * single page read: losing a few costs a report a few rows, while admitting
 * them under load costs shoppers. Browsers send them with a beacon and never
 * wait, so a 503 here is invisible to the visitor.
 */
const ANALYTICS_SHARE = 0.75;
const ANALYTICS = /^\/api\/v1\/(events|vitals)(\/|$)/;
/** Never shed: monitors must see an overloaded instance, not a 503. */
const EXEMPT = /^\/(health|metrics)(\/|$)/;
const RETRY_AFTER_SECONDS = 5;
const LOG_EVERY_MS = 60_000;

export const shedTotal = new Counter({
  name: 'nasch_http_shed_total',
  help: 'Requests answered 503 at once because the instance was at capacity.',
  labelNames: ['kind'] as const,
  registers: [registry],
});
export const inFlightGauge = new Gauge({
  name: 'nasch_http_in_flight',
  help: 'Requests being worked on now.',
  registers: [registry],
});

/** `MAX_IN_FLIGHT`: a positive whole number, `0` to switch shedding off. */
export function maxInFlight(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_MAX_IN_FLIGHT;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_MAX_IN_FLIGHT;
}

export type RequestKind = 'analytics' | 'read' | 'write';

export function kindOf(method: string, path: string): RequestKind {
  if (ANALYTICS.test(path)) return 'analytics';
  return method === 'GET' || method === 'HEAD' ? 'read' : 'write';
}

const SHARE: Record<RequestKind, number> = {
  analytics: ANALYTICS_SHARE,
  read: 1,
  write: WRITE_HEADROOM,
};

/** Whether a request arriving now is turned away. */
export function shouldShed(
  inFlight: number,
  max: number,
  method: string,
  path: string,
): boolean {
  if (max === 0 || EXEMPT.test(path)) return false;
  return inFlight >= Math.ceil(max * SHARE[kindOf(method, path)]);
}

/**
 * Load shedding (M-47). Without it, traffic past what the instance can serve
 * queues without bound: every request waits behind all the others, they all
 * time out together, and the work goes on after the shoppers have left, so the
 * outage outlasts the spike (measured: collapse at 1.5× capacity, backlog still
 * draining 20 s later). With a cap on requests in flight, the excess gets an
 * immediate 503 with Retry-After while the admitted ones keep their normal
 * speed. Writes have headroom over reads, so placing an order is the last
 * thing to be turned away; visit statistics are the first (D-114).
 */
@Injectable()
export class LoadSheddingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('LoadShedding');
  private readonly max = maxInFlight(process.env.MAX_IN_FLIGHT);
  private inFlight = 0;
  private lastLog = 0;

  use(req: Request, res: Response, next: NextFunction): void {
    // The address as the client sent it: `req.path` is relative to wherever
    // the middleware was mounted, and the rules name full paths.
    const path = (req.originalUrl || req.url).split('?')[0];
    if (shouldShed(this.inFlight, this.max, req.method, path)) {
      shedTotal.inc({ kind: kindOf(req.method, path) });
      const now = Date.now();
      if (now - this.lastLog >= LOG_EVERY_MS) {
        this.lastLog = now;
        this.logger.warn(
          `At capacity (${this.inFlight} in flight): shedding load`,
        );
      }
      res.setHeader('Retry-After', String(RETRY_AFTER_SECONDS));
      res.status(503).json({
        statusCode: 503,
        success: false,
        message: 'The shop is very busy. Please try again in a few seconds.',
      });
      return;
    }
    this.inFlight++;
    inFlightGauge.set(this.inFlight);
    // `close` fires once whether the response finished or the client left.
    res.once('close', () => {
      this.inFlight--;
      inFlightGauge.set(this.inFlight);
    });
    next();
  }
}
