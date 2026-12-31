import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { addDays, dhakaDate, dhakaDayStart } from 'src/common/dhaka-time';
import { jobFailed, jobSucceeded } from 'src/common/metrics';
import { rawKeptFrom } from './analytics-retention';
import { AnalyticsRepository } from './analytics.repository';
import { runsSchedulers } from 'src/common/schedulers';
import { ConfigService } from '@nestjs/config';

const EVERY_MS = 6 * 60 * 60_000;
const FIRST_RUN_DELAY_MS = 10 * 60_000;
/** Days folded per run, so a first run on a large backlog stays short. */
const DAYS_PER_RUN = 31;
/** Page-speed samples (D-86). */
export const VITALS_KEPT_DAYS = 90;

/**
 * Keeps raw analytics events for 13 months, then folds each older Dhaka day
 * into daily totals (`analytics_daily`) and deletes the raw rows (SECURITY.md,
 * R-14). Raw events carry pseudonymous visitor and session keys and the paths
 * people visited; the totals carry neither. Oldest day first, so the backlog
 * shrinks from the far end. Idempotent: several instances running it at once
 * only repeat a no-op (each day is one transaction).
 */
@Injectable()
export class AnalyticsRetentionScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(AnalyticsRetentionScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (!runsSchedulers(this.config)) return;
    this.first = setTimeout(() => void this.tick(), FIRST_RUN_DELAY_MS);
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
    this.first.unref();
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  /** Fold what is past the window. Returns the raw events folded. Never throws. */
  async tick(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let events = 0;
    try {
      const keptFrom = dhakaDayStart(rawKeptFrom(now));
      for (let i = 0; i < DAYS_PER_RUN; i++) {
        const oldest = await this.repo.oldestEventAt();
        if (!oldest || oldest >= keptFrom) break;
        const day = dhakaDate(oldest);
        const r = await this.repo.foldDay(
          new Date(`${day}T00:00:00Z`),
          dhakaDayStart(day),
          dhakaDayStart(addDays(day, 1)),
        );
        events += r.events;
      }
      // Page-speed samples carry no person; 90 days covers any comparison.
      const vitals = await this.repo.deleteVitalsBefore(
        new Date(now.getTime() - VITALS_KEPT_DAYS * 86_400_000),
      );
      if (vitals)
        this.logger.log(
          `Analytics retention: ${vitals} page-speed sample(s) older than ${VITALS_KEPT_DAYS} days deleted`,
        );
      if (events)
        this.logger.log(
          `Analytics retention: ${events} raw event(s) older than ${rawKeptFrom(now)} folded into daily totals`,
        );
      jobSucceeded('analytics-retention');
      return events;
    } catch (error) {
      jobFailed(
        'analytics-retention',
        this.logger,
        error,
        'Analytics retention sweep failed',
      );
      return events;
    } finally {
      this.running = false;
    }
  }
}
