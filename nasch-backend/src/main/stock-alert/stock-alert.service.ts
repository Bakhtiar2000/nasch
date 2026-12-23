import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationService } from 'src/main/notification/notification.service';
import { STOCK_TEMPLATE } from 'src/main/notification/notification-templates';
import { alertProblem, firstName, productUrl } from './stock-alert-rules';
import { StockAlertRepository } from './stock-alert.repository';
import { runJob } from 'src/common/metrics';
import { runsSchedulers } from 'src/common/schedulers';

const SWEEP_MS = 60_000;
const BATCH = 50;
export const ALERT_LIMIT = 50;

/**
 * "Tell me when it is back". A sweep, not a hook in every stock path: any way
 * stock comes back (purchase, adjustment, cancellation, stock take) is caught,
 * and each request is sent once (compare-and-set on `subscribedAt`).
 */
@Injectable()
export class StockAlertService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(StockAlertService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly repo: StockAlertRepository,
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    // Tests drive `releaseDue` themselves.
    if (this.config.get<string>('NOTIFICATIONS_SWEEP') === 'off') return;
    if (!runsSchedulers(this.config)) return;
    this.timer = setInterval(
      () => void runJob('stock-alerts', this.logger, () => this.releaseDue()),
      SWEEP_MS,
    );
    this.timer.unref();
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async subscribe(userId: string, variantId: string) {
    const problem = alertProblem(await this.repo.variant(variantId));
    if (problem === 'not-found')
      throw new HttpException('Product not found', HttpStatus.NOT_FOUND);
    if (problem === 'in-stock')
      throw new HttpException(
        'It is in stock now: you can order it.',
        HttpStatus.CONFLICT,
      );
    if (problem === 'not-tracked')
      throw new HttpException(
        'This is made to order, so it does not run out.',
        HttpStatus.CONFLICT,
      );
    const waiting = await this.repo.waiting(userId);
    if (!waiting.includes(variantId) && waiting.length >= ALERT_LIMIT)
      throw new HttpException(
        `You can wait for up to ${ALERT_LIMIT} products at a time.`,
        HttpStatus.CONFLICT,
      );
    await this.repo.subscribe(userId, variantId);
    return this.repo.waiting(userId);
  }

  async unsubscribe(userId: string, variantId: string) {
    await this.repo.unsubscribe(userId, variantId);
    return this.repo.waiting(userId);
  }

  waiting(userId: string) {
    return this.repo.waiting(userId);
  }

  /** Queue a message for each alert whose variant is buyable again. Returns how many. */
  async releaseDue(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let released = 0;
    try {
      const base =
        this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
      for (let batch = 0; batch < 10; batch++) {
        const rows = await this.repo.due(BATCH);
        for (const a of rows) {
          const { user } = a;
          const p = a.variant.product;
          const name =
            p.translations.find((t) => t.locale === user.locale)?.name ??
            p.translations[0]?.name ??
            p.slug;
          const channel = user.phone ? 'SMS' : user.email ? 'EMAIL' : null;
          // Queue first under a key unique to this request, then claim it:
          // a second worker queues the same key (deduplicated) and loses the claim.
          if (channel)
            await this.notifications.notify({
              key: `stock-alert:${a.id}:${a.subscribedAt.getTime()}:${channel}`,
              channel,
              to: channel === 'SMS' ? user.phone! : user.email!,
              template: STOCK_TEMPLATE,
              locale: user.locale,
              data: {
                name: firstName(user.fullName),
                product: name,
                link: productUrl(base, user.locale, p.slug),
              },
            });
          if (await this.repo.markSent(a.id, a.subscribedAt, now))
            released += 1;
        }
        if (rows.length < BATCH) break;
      }
    } catch (e) {
      this.logger.error(
        `Back-in-stock sweep failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      this.running = false;
    }
    return released;
  }
}
