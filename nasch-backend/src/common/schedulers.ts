import type { ConfigService } from '@nestjs/config';

/**
 * Whether this instance runs the background sweeps (`RUN_SCHEDULERS`, default
 * on). Every sweep is safe to run on several instances at once (each claims
 * its rows or is idempotent), so this only saves repeated work: set it to
 * `false` on all but one instance, or on all API instances when a separate
 * worker runs them. Per-instance caches (campaign prices) refresh regardless.
 */
export const runsSchedulers = (config: ConfigService): boolean =>
  (config.get<string>('RUN_SCHEDULERS') ?? '').trim().toLowerCase() !== 'false';
