import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { collectDefaultMetrics, Gauge } from 'prom-client';
import { registry } from 'src/common/metrics';
import { MetricsRepository, type OutboxStats } from './metrics.repository';

/** A scrape must answer even when the database does not. */
const DATABASE_TIMEOUT_MS = 2_000;

/** Seconds the longest-waiting due message has waited; 0 when none is due. */
export function outboxLagSeconds(stats: OutboxStats, now: Date): number {
  if (!stats.oldestDueAt) return 0;
  return Math.max(0, (now.getTime() - stats.oldestDueAt.getTime()) / 1000);
}

/**
 * Serves the Prometheus registry (`src/common/metrics.ts`) and adds what is
 * read at scrape time: the notification outbox and the process's own figures
 * (memory, CPU, event-loop delay). Outbox lag counts only messages that are
 * due: one waiting out a retry delay is not late, and one being sent right now
 * has its lease pushed into the future, so it is not counted either.
 */
@Injectable()
export class MetricsService implements OnModuleInit {
  private readonly logger = new Logger(MetricsService.name);
  private readonly pending: Gauge;
  private readonly failed: Gauge;
  private readonly lag: Gauge;
  private readonly databaseUp: Gauge;

  constructor(private readonly repo: MetricsRepository) {
    const gauge = (name: string, help: string) => {
      registry.removeSingleMetric(name);
      return new Gauge({ name, help, registers: [registry] });
    };
    this.pending = gauge(
      'nasch_notifications_pending',
      'Messages waiting to be sent, including those waiting out a retry delay.',
    );
    this.failed = gauge(
      'nasch_notifications_failed',
      'Messages that used up every attempt (dead letters) and wait for staff.',
    );
    this.lag = gauge(
      'nasch_notifications_due_lag_seconds',
      'How long the longest-waiting message that is due has been due.',
    );
    this.databaseUp = gauge(
      'nasch_metrics_database_up',
      '1 when the outbox figures in this scrape are fresh, 0 when the database did not answer in time.',
    );
  }

  onModuleInit() {
    // Once per process: a second registration of the same names throws.
    if (!registry.getSingleMetric('process_cpu_user_seconds_total'))
      collectDefaultMetrics({ register: registry });
  }

  /** The Prometheus text exposition, with fresh outbox figures. */
  async scrape(
    now = new Date(),
  ): Promise<{ contentType: string; body: string }> {
    await this.refreshOutbox(now);
    return {
      contentType: registry.contentType,
      body: await registry.metrics(),
    };
  }

  private async refreshOutbox(now: Date) {
    let timer: NodeJS.Timeout | undefined;
    try {
      const stats = await Promise.race([
        this.repo.outbox(now),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`timed out after ${DATABASE_TIMEOUT_MS}ms`)),
            DATABASE_TIMEOUT_MS,
          );
        }),
      ]);
      this.pending.set(stats.pending);
      this.failed.set(stats.failed);
      this.lag.set(outboxLagSeconds(stats, now));
      this.databaseUp.set(1);
    } catch (error) {
      // Keep the last figures rather than report zeros that look healthy.
      this.databaseUp.set(0);
      this.logger.error('Metrics: outbox figures unavailable', error);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
