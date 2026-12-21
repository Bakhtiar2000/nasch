import * as Sentry from '@sentry/nestjs';
import type { ErrorEvent } from '@sentry/nestjs';
import { redactUrl } from './common/redact';

/**
 * Error reporting, off unless a DSN is configured.
 *
 * The vendor choice is the owner's (`RUNBOOK.md` §4) and the account is theirs
 * to create, so this ships **dormant**: with `SENTRY_DSN` unset — which is the
 * state of every environment today — `initSentry` returns without loading a
 * transport, opening a socket or installing a single instrumentation hook. It
 * becomes live by setting one environment variable, with no code change and no
 * deploy of anything but configuration.
 *
 * That is deliberate. The alternative was to leave the wiring out entirely
 * until an account existed, which means the day someone finally wants errors
 * collected is also the day they discover what has to be scrubbed and where.
 * The scrubbing is the part that needs thought, so it is the part written now,
 * while the two rules it has to satisfy are still fresh:
 *
 * - **Request bodies never leave the process.** Same reasoning as the request
 *   logger: passwords, reset tokens and gateway payloads all travel in bodies,
 *   and no allow-list of "safe" endpoints stays correct as routes are added.
 * - **URLs are scrubbed through `redactUrl`.** `GET /cart/guest/:guestToken`
 *   carries a bearer token in its path (F-26). Reported unscrubbed, that token
 *   would come to rest in a third party's storage, which is strictly worse
 *   than the log line the redaction exists to prevent.
 */

/** The one switch. An empty or missing DSN means the whole thing is inert. */
export function sentryEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return typeof env.SENTRY_DSN === 'string' && env.SENTRY_DSN.trim().length > 0;
}

/**
 * Strip everything that must not leave the process.
 *
 * Exported and tested directly, because this is the part that has to be right:
 * a mistake here is not a crash, it is a quiet leak into someone else's
 * database, discovered by nobody. Written to fail safe — it deletes what it
 * does not recognise rather than passing it through.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    // The body, in every spelling Sentry might have collected it under.
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;

    if (typeof event.request.url === 'string') {
      event.request.url = redactUrl(event.request.url);
    }
    // `query_string` is the raw query, which `redactUrl` has already dealt
    // with inside `url`; keeping a second unscrubbed copy would undo it.
    delete event.request.query_string;
  }

  // Breadcrumbs record outgoing HTTP calls and route changes, both of which
  // carry URLs.
  if (event.breadcrumbs) {
    for (const crumb of event.breadcrumbs) {
      const url: unknown = crumb.data?.url;
      if (crumb.data && typeof url === 'string') {
        crumb.data.url = redactUrl(url);
      }
    }
  }

  // A transaction name is `GET /some/path`, not a URL — hand the whole string
  // to `redactUrl` and the method becomes the first path segment, which both
  // mangles the name and stops the prefixes matching.
  if (typeof event.transaction === 'string') {
    const parts = /^([A-Z]+) (\/.*)$/.exec(event.transaction);
    event.transaction = parts
      ? `${parts[1]} ${redactUrl(parts[2])}`
      : event.transaction;
  }

  return event;
}

/**
 * Initialise reporting if a DSN is present. Safe to call unconditionally.
 *
 * Called first in `main.ts`, before the Nest application is created, because
 * Sentry's Nest integration installs instrumentation by patching modules as
 * they load — started afterwards, it would miss exactly the framework it is
 * meant to be watching.
 */
export function initSentry(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!sentryEnabled(env)) return false;

  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV ?? 'development',
    release: env.SENTRY_RELEASE,

    // Performance tracing defaults to off. It is a sampling decision with a
    // cost attached, and one nobody has taken yet — `SENTRY_TRACES_SAMPLE_RATE`
    // turns it on deliberately rather than it arriving as a surprise on a bill.
    tracesSampleRate: Number(env.SENTRY_TRACES_SAMPLE_RATE ?? 0),

    beforeSend(event: ErrorEvent) {
      return scrubEvent(event);
    },
  });

  return true;
}

/**
 * Report an exception, if reporting is on. A no-op otherwise.
 *
 * Kept as a named function rather than calling `Sentry.captureException` at
 * each site so that there is one place to look for "what do we report", and so
 * that call sites do not have to know whether a DSN exists.
 */
export function reportException(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  if (!sentryEnabled()) return;

  Sentry.captureException(error, context ? { extra: context } : undefined);
}
