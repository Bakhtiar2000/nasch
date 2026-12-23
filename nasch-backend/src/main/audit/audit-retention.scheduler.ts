import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from './audit.service';
import { jobFailed, jobSucceeded } from 'src/common/metrics';
import { runsSchedulers } from 'src/common/schedulers';

export const DEFAULT_AUDIT_RETENTION_DAYS = 365;
/**
 * The shortest retention a deployment may set. A trail that can be made to
 * forget within days is not a trail: whoever needs it is usually asking weeks
 * after the fact.
 */
export const MIN_AUDIT_RETENTION_DAYS = 90;
const SWEEP_EVERY_MS = 24 * 60 * 60_000;
const FIRST_RUN_DELAY_MS = 5 * 60_000;

/**
 * Days the deployment keeps audit entries: `AUDIT_RETENTION_DAYS`, default
 * 365, never under 90. A deployment setting, deliberately not a shop's: an
 * admin who could shorten it could erase their own trail.
 */
export function auditRetentionDays(raw: string | undefined): {
  days: number;
  warning: string | null;
} {
  if (raw === undefined || raw.trim() === '') {
    return { days: DEFAULT_AUDIT_RETENTION_DAYS, warning: null };
  }
  const days = Number(raw);
  if (!Number.isInteger(days) || days <= 0) {
    return {
      days: DEFAULT_AUDIT_RETENTION_DAYS,
      warning: `AUDIT_RETENTION_DAYS="${raw}" is not a whole number of days; keeping ${DEFAULT_AUDIT_RETENTION_DAYS}`,
    };
  }
  if (days < MIN_AUDIT_RETENTION_DAYS) {
    return {
      days: MIN_AUDIT_RETENTION_DAYS,
      warning: `AUDIT_RETENTION_DAYS=${days} is under the ${MIN_AUDIT_RETENTION_DAYS}-day floor; keeping ${MIN_AUDIT_RETENTION_DAYS}`,
    };
  }
  return { days, warning: null };
}

/**
 * Deletes audit entries older than the retention period, once a day, shop by
 * shop (Module 19). The log grows faster than any other table — every console
 * change and every sign-in adds a row — and the deletes are the only ones the
 * table allows (`AuditRepository.purgeBefore`). Idempotent, so several
 * instances running it at once only repeat a no-op.
 */
@Injectable()
export class AuditRetentionScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(AuditRetentionScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;
  private running = false;
  private days = DEFAULT_AUDIT_RETENTION_DAYS;

  constructor(
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    const { days, warning } = auditRetentionDays(
      this.config.get<string>('AUDIT_RETENTION_DAYS'),
    );
    if (warning) this.logger.warn(warning);
    this.days = days;
    if (!runsSchedulers(this.config)) return;
    this.first = setTimeout(() => void this.tick(), FIRST_RUN_DELAY_MS);
    this.timer = setInterval(() => void this.tick(), SWEEP_EVERY_MS);
    this.first.unref();
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return 0;
    this.running = true;
    try {
      const cutoff = new Date(now.getTime() - this.days * 24 * 60 * 60_000);
      let purged = 0;
      purged = await this.audit.purgeBefore(cutoff);
      if (purged) {
        this.logger.log(
          `Audit retention: ${purged} entr${purged === 1 ? 'y' : 'ies'} older than ${this.days} days deleted`,
        );
      }
      jobSucceeded('audit-retention');
      return purged;
    } catch (error) {
      jobFailed(
        'audit-retention',
        this.logger,
        error,
        'Audit retention sweep failed',
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}
