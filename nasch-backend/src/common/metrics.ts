import type { Logger } from '@nestjs/common';
import type { Request } from 'express';
import { Counter, Gauge, Histogram, Registry } from 'prom-client';
import { errorMessage } from './errors';

/**
 * The process's Prometheus instruments (M-48), served by `GET /metrics`.
 *
 * Module-level on purpose: the HTTP middleware and the background sweeps
 * record into them without being handed a service, so adding a metric never
 * changes a constructor. Each Jest file gets its own module registry, so tests
 * never collide on a metric name.
 *
 * Labels are kept to a small, fixed set. A label taken from the request (a raw
 * URL, a user id, a slug) would create a new time series per value and is
 * never used: routes are labelled by their pattern, and an unmatched path is
 * `unmatched`.
 */
export const registry = new Registry();

export const httpRequests = new Counter({
  name: 'nasch_http_requests_total',
  help: 'Completed HTTP requests by route pattern and status class.',
  labelNames: ['method', 'route', 'status'] as const,
  registers: [registry],
});

export const httpDuration = new Histogram({
  name: 'nasch_http_request_duration_seconds',
  help: 'Time from request to response finished, by route pattern.',
  labelNames: ['method', 'route'] as const,
  // The p95 alert is at 1.5 s, so there is a bucket edge on it.
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 1.5, 2.5, 5, 10],
  registers: [registry],
});

/** Bot checks (D-93) by result: passed, refused, or skipped (Cloudflare unreachable). */
export const botChecks = new Counter({
  name: 'nasch_bot_checks_total',
  help: 'Turnstile bot checks by result (passed, refused, unavailable).',
  labelNames: ['result'] as const,
  registers: [registry],
});

/**
 * One-time codes by channel (sms, email), purpose and result: sent, or
 * refused by the per-connection daily cap. The SMS spend alert reads it.
 */
export const otpCodes = new Counter({
  name: 'nasch_otp_codes_total',
  help: 'One-time codes by channel, purpose and result (sent, ip_capped).',
  labelNames: ['channel', 'purpose', 'result'] as const,
  registers: [registry],
});

export const jobRuns = new Counter({
  name: 'nasch_job_runs_total',
  help: 'Background sweep runs by job and result (success or failure).',
  labelNames: ['job', 'result'] as const,
  registers: [registry],
});

export const jobLastSuccess = new Gauge({
  name: 'nasch_job_last_success_timestamp_seconds',
  help: 'Unix time a background sweep last finished without error.',
  labelNames: ['job'] as const,
  registers: [registry],
});

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);

/**
 * The route pattern a request matched (`/products/:slug`), without the API
 * prefix; `unmatched` when nothing matched (a 404 probe, a bad method).
 */
export function routeLabel(req: Pick<Request, 'route' | 'baseUrl'>): string {
  const pattern = (req.route as { path?: unknown } | undefined)?.path;
  if (typeof pattern !== 'string') return 'unmatched';
  const full = `${req.baseUrl ?? ''}${pattern}`.replace(/^\/api\/v\d+/, '');
  return full === '' ? '/' : full;
}

export const statusClass = (status: number) =>
  status >= 100 && status < 600 ? `${Math.floor(status / 100)}xx` : 'other';

export function recordRequest(
  req: Pick<Request, 'route' | 'baseUrl' | 'method'>,
  status: number,
  seconds: number,
) {
  const method = METHODS.has(req.method) ? req.method : 'OTHER';
  const route = routeLabel(req);
  httpRequests.inc({ method, route, status: statusClass(status) });
  httpDuration.observe({ method, route }, seconds);
}

/** Every background sweep, by the name its metrics carry. */
export type JobName =
  | 'notifications'
  | 'cart-reminders'
  | 'stock-alerts'
  | 'campaign-prices'
  | 'sort-prices'
  | 'audit-retention'
  | 'analytics-retention'
  | 'notification-retention'
  | 'indexnow'
  | 'occasion-reminders'
  | 'referral-rewards';

export function jobSucceeded(job: JobName, at: Date = new Date()) {
  jobRuns.inc({ job, result: 'success' });
  jobLastSuccess.set({ job }, Math.floor(at.getTime() / 1000));
}

export function jobFailed(
  job: JobName,
  logger: Pick<Logger, 'error'>,
  error: unknown,
  what = `Background job "${job}" failed`,
) {
  jobRuns.inc({ job, result: 'failure' });
  logger.error(`${what}: ${errorMessage(error, 'unknown error')}`);
}

/**
 * Run one sweep from a timer. Never rejects: a timer callback's rejected
 * promise is an unhandled rejection, and Node's default answer to that is to
 * exit the process, so one database blip during a sweep would take the whole
 * API down. The failure is logged and counted instead, and the next tick tries
 * again.
 */
export async function runJob(
  job: JobName,
  logger: Pick<Logger, 'error'>,
  fn: () => Promise<unknown>,
): Promise<void> {
  try {
    await fn();
    jobSucceeded(job);
  } catch (error) {
    jobFailed(job, logger, error);
  }
}
