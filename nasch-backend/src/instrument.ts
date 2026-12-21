/**
 * Side-effect module: start error reporting before anything else loads.
 *
 * This exists as its own file rather than as a call at the top of `main.ts`
 * because module *evaluation* order is what matters here, and that is only
 * guaranteed by import order. A bare `initSentry()` sitting between two
 * imports looks like it runs first and does not reliably do so — the compiler
 * is free to emit the `require`s ahead of it, and then Sentry patches a
 * framework that has already finished loading.
 *
 * `initSentry` does nothing at all when `SENTRY_DSN` is unset, which is every
 * environment today. See `sentry.ts`.
 */
import { initSentry } from './sentry';

initSentry();
