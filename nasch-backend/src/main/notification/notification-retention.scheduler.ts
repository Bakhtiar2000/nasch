import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { jobFailed, jobSucceeded } from 'src/common/metrics';
import { NotificationRepository } from './notification.repository';
import { runsSchedulers } from 'src/common/schedulers';
import { ConfigService } from '@nestjs/config';

/** Sent and failed messages are kept this long (SECURITY.md). */
export const NOTIFICATION_RETENTION_DAYS = 90;
const EVERY_MS = 24 * 60 * 60_000;
const FIRST_RUN_DELAY_MS = 7 * 60_000;

/**
 * Deletes sent and given-up messages older than 90 days, once a day. The
 * outbox is a delivery queue, not an archive: what happened to an order is in
 * its timeline. Idempotent, so several instances running it only repeat a
 * no-op.
 */
@Injectable()
export class NotificationRetentionScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(NotificationRetentionScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;

  constructor(
    private readonly repo: NotificationRepository,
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

  /** Returns how many messages were deleted. Never throws. */
  async tick(now = new Date()): Promise<number> {
    try {
      const cutoff = new Date(
        now.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60_000,
      );
      const purged = await this.repo.purgeBefore(cutoff);
      if (purged)
        this.logger.log(
          `Notification retention: ${purged} message(s) older than ${NOTIFICATION_RETENTION_DAYS} days deleted`,
        );
      jobSucceeded('notification-retention', now);
      return purged;
    } catch (error) {
      jobFailed(
        'notification-retention',
        this.logger,
        error,
        'Notification retention sweep failed',
      );
      return 0;
    }
  }
}
