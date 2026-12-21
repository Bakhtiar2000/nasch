import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Locale, NotificationChannel } from 'src/generated/prisma';
import { MailService } from 'src/lib/mail.service';
import { SmsService } from 'src/lib/sms.service';
import {
  MAX_ATTEMPTS,
  nextAttempt,
  renderMessage,
  type OrderMessageData,
} from './notification-templates';
import { NotificationRepository } from './notification.repository';

export interface NotifyInput {
  /** `order:{id}:status:CONFIRMED:sms` — one message per key, ever. */
  key: string;
  channel: NotificationChannel;
  to: string;
  template: string;
  locale: Locale;
  data: OrderMessageData;
}

const SWEEP_MS = 15_000;
const LEASE_MS = 2 * 60_000;

/**
 * The only way a message leaves the system. `notify` writes a row and returns;
 * the sweeper sends it after the response. It never throws: a notification can
 * fail, an order must not (CLAUDE.md).
 */
@Injectable()
export class NotificationService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(NotificationService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly repo: NotificationRepository,
    private readonly mail: MailService,
    private readonly sms: SmsService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    // Tests drive `dispatchDue` themselves.
    if (this.config.get<string>('NOTIFICATIONS_SWEEP') === 'off') return;
    this.timer = setInterval(() => void this.dispatchDue(), SWEEP_MS);
    this.timer.unref();
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async notify(input: NotifyInput): Promise<void> {
    try {
      await this.repo.enqueue({
        dedupeKey: input.key,
        channel: input.channel,
        recipient: input.to,
        template: input.template,
        locale: input.locale,
        data: input.data as unknown as object,
      });
    } catch (e) {
      this.logger.error(
        `Could not queue "${input.template}": ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  /** Send what is due. Returns how many went out. */
  async dispatchDue(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let sent = 0;
    try {
      const rows = await this.repo.claimDue(20, now, LEASE_MS);
      for (const row of rows) {
        try {
          const msg = renderMessage(
            row.template,
            row.locale,
            row.data as unknown as OrderMessageData,
          );
          if (row.channel === 'EMAIL')
            await this.mail.send(row.recipient, msg.subject, msg.text);
          else await this.sms.send(row.recipient, msg.text);
          await this.repo.markSent(row.id, new Date());
          sent += 1;
        } catch (e) {
          const attempts = row.attempts + 1;
          await this.repo.markFailed(
            row.id,
            attempts,
            e instanceof Error ? e.message : String(e),
            attempts >= MAX_ATTEMPTS ? null : nextAttempt(attempts, new Date()),
          );
        }
      }
    } finally {
      this.running = false;
    }
    return sent;
  }

  list(status?: 'PENDING' | 'SENT' | 'FAILED') {
    return this.repo.list(status, 100);
  }

  async retry(id: string) {
    const r = await this.repo.retry(id);
    if (r.count !== 1)
      throw new HttpException(
        'Only a failed message can be retried',
        HttpStatus.CONFLICT,
      );
  }
}
