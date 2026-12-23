import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { allowedOrigins } from './common/same-origin';
import { GlobalErrorHandlerFilter } from './error/globalErrorHandler.filter';

export const API_PREFIX = 'api/v1';

/**
 * Everything the running API applies around its routes: the proxy hop count,
 * helmet, body limits, cookies, CORS, the validation pipe and the error
 * filter.
 *
 * One function, called by `main.ts` and by the e2e suite, so the tests
 * exercise the application as it is deployed — the envelope, the 404
 * wording and the validation messages all come from here, and a test app
 * built without them would be testing something nobody runs.
 */
export function configureApp(app: NestExpressApplication): void {
  /**
   * Whether to believe `X-Forwarded-For`.
   *
   * This decides what `req.ip` is, and therefore who the rate limiter counts.
   * Both defaults are wrong somewhere, so it is configuration, not a constant:
   *
   * - **Off behind a proxy** — every request carries the proxy's address, so
   *   all callers share one bucket and the first burst locks out everybody.
   *   A rate limiter that cannot tell clients apart is a self-inflicted outage.
   * - **On when directly exposed** — the client sets the header itself, so it
   *   can mint a new identity per request and the limit stops existing.
   *
   * Off by default (correct for local development, and the safe failure);
   * `TRUST_PROXY` is the hop count to trust once a proxy is actually in front.
   */
  const trustProxy = Number(process.env.TRUST_PROXY ?? 0);
  if (trustProxy > 0) app.set('trust proxy', trustProxy);

  /**
   * `helmet` with two deliberate departures from its defaults, both because
   * this process serves an API rather than HTML:
   *
   * - **CSP off.** A Content-Security-Policy governs what a *document* may
   *   load; there is no document here. Left on, its defaults break the Swagger
   *   UI that Phase 3.5 will publish, for no gain in the meantime.
   * - **CORP cross-origin.** The storefront is served from another origin, and
   *   helmet's `same-origin` default would block it. CORS is what actually
   *   decides who may call this API, and that list stays explicit below.
   */
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  /**
   * Request-size limits, stated rather than inherited.
   *
   * 100 kB is already Express's default, so this changes no behaviour today —
   * the point is that the limit is now visible and owned. An unstated default
   * is one dependency bump away from becoming a different unstated default,
   * and the first sign of that is a memory graph rather than a test failure.
   *
   * Uploads do not pass through here: multipart is multer's, and its own size
   * limit is F-27, in the next step.
   */
  const bodyLimit = process.env.BODY_LIMIT ?? '100kb';
  app.useBodyParser('json', { limit: bodyLimit });
  app.useBodyParser('urlencoded', { limit: bodyLimit, extended: true });

  app.use(cookieParser());

  /**
   * Nothing this API answers may be kept by a shared cache (SECURITY.md §8,
   * cache poisoning). Many answers depend on who asks in a way a cache keyed
   * by URL cannot see: the refresh cookie (`/auth/refresh` returns an access
   * token), the basket token header, a tracking phone. The storefront caches
   * what it may itself (`"use cache"` keys on its own arguments, not on these
   * headers), so the API gives every caller a fresh answer. A handler that
   * sets its own `Cache-Control` replaces this one.
   */
  app.use(
    (
      _req: unknown,
      res: { setHeader(k: string, v: string): void },
      next: () => void,
    ) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    },
  );

  // Versioned API (D-02). Liveness/readiness stay at the root: probes and
  // load balancers are configured once and must not move with an API version.
  // Operations endpoints sit outside the prefix, so the storefront's
  // `/backend` → `/api/v1` proxy never reaches them.
  app.setGlobalPrefix(API_PREFIX, {
    exclude: ['health', 'health/ready', 'metrics'],
  });

  // The browser normally reaches the API on the storefront's own origin (via
  // the /backend proxy), so CORS only matters for tools and direct calls.
  const corsOrigins = allowedOrigins();

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new GlobalErrorHandlerFilter());
}
