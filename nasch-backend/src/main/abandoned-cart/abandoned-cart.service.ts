import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsentChannel } from 'src/generated/prisma';
import { ConsentService } from 'src/main/consent/consent.service';
import { NotificationService } from 'src/main/notification/notification.service';
import { CART_REMINDER } from 'src/main/notification/notification-templates';
import { SettingService } from 'src/main/setting/setting.service';
import { firstName } from 'src/main/stock-alert/stock-alert-rules';
import {
  activityWindow,
  dueReminder,
  type ReminderRule,
} from './cart-reminder-rules';
import { AbandonedCartRepository } from './abandoned-cart.repository';
import { runJob } from 'src/common/metrics';
import { runsSchedulers } from 'src/common/schedulers';

const SWEEP_MS = 10 * 60_000;
const BATCH = 100;

/**
 * Basket reminders (M-38). Promotional, so: only signed-in customers whose
 * latest consent for the channel grants it, email first, SMS otherwise; capped
 * per basket; never for someone who has ordered since; off until switched on.
 */
@Injectable()
export class AbandonedCartService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(AbandonedCartService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly repo: AbandonedCartRepository,
    private readonly settings: SettingService,
    private readonly consent: ConsentService,
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get<string>('NOTIFICATIONS_SWEEP') === 'off') return;
    if (!runsSchedulers(this.config)) return;
    this.timer = setInterval(
      () => void runJob('cart-reminders', this.logger, () => this.sweep()),
      SWEEP_MS,
    );
    this.timer.unref();
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  private async rule(): Promise<ReminderRule> {
    const [firstAfterHours, repeatAfterHours, maxReminders, stopAfterDays] =
      await Promise.all([
        this.settings.get<number>('cartReminder.firstAfterHours'),
        this.settings.get<number>('cartReminder.repeatAfterHours'),
        this.settings.get<number>('cartReminder.maxReminders'),
        this.settings.get<number>('cartReminder.stopAfterDays'),
      ]);
    return { firstAfterHours, repeatAfterHours, maxReminders, stopAfterDays };
  }

  /** Send what is due. Returns how many reminders were queued. */
  async sweep(now = new Date()): Promise<number> {
    if (this.running) return 0;
    if (!(await this.settings.get<boolean>('cartReminder.enabled'))) return 0;
    this.running = true;
    let queued = 0;
    try {
      const rule = await this.rule();
      const { from, to } = activityWindow(now, rule);
      const base = (
        this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000'
      ).replace(/\/+$/, '');
      for (let skip = 0; ; skip += BATCH) {
        const carts = await this.repo.carts(from, to, skip, BATCH);
        const users = new Map(
          (await this.repo.users(carts.map((c) => c.userId!))).map((u) => [
            u.id,
            u,
          ]),
        );
        for (const c of carts) {
          const user = users.get(c.userId!);
          if (!user) continue;
          const sent = c.reminders.filter(
            (r) => r.cartUpdatedAt.getTime() === c.updatedAt.getTime(),
          );
          const sequence = dueReminder(c.updatedAt, sent, now, rule);
          if (!sequence) continue;
          if (await this.repo.orderedSince(user.id, c.updatedAt)) continue;
          const channel =
            user.email &&
            (await this.consent.canSend(ConsentChannel.EMAIL, user.email))
              ? ConsentChannel.EMAIL
              : user.phone &&
                  (await this.consent.canSend(ConsentChannel.SMS, user.phone))
                ? ConsentChannel.SMS
                : null;
          if (!channel) continue;
          const claimed = await this.repo.claim({
            cartId: c.id,
            userId: user.id,
            cartUpdatedAt: c.updatedAt,
            sequence,
            channel,
          });
          if (!claimed) continue;
          const to = channel === 'EMAIL' ? user.email! : user.phone!;
          await this.notifications.notify({
            key: `cart-reminder:${claimed.id}`,
            channel,
            to,
            template: CART_REMINDER,
            locale: user.locale,
            data: {
              name: firstName(user.fullName),
              items: c.items.reduce((n, i) => n + i.quantity, 0),
              link: `${base}/cart`,
              ...(channel === 'EMAIL'
                ? { unsubscribe: this.consent.unsubscribeLink(to) }
                : {}),
            },
          });
          queued += 1;
        }
        if (carts.length < BATCH) break;
      }
    } catch (e) {
      this.logger.error(
        `Basket reminder sweep failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      this.running = false;
    }
    return queued;
  }

  /** The console view: baskets left now, and what reminders achieved. */
  async report(pageNumber = 1) {
    const now = new Date();
    const rule = await this.rule();
    const { from, to } = activityWindow(now, rule);
    const size = 25;
    // The list shows guests' baskets too (D-114); only signed-in customers
    // can be reminded, because only they have an address to remind.
    const [carts, total, stats, enabled] = await Promise.all([
      this.repo.carts(from, to, (pageNumber - 1) * size, size, true),
      this.repo.count(from, to, true),
      this.repo.stats(new Date(now.getTime() - 30 * 24 * 3_600_000)),
      this.settings.get<boolean>('cartReminder.enabled'),
    ]);
    const [accounts, owners] = await Promise.all([
      this.repo.users(carts.flatMap((c) => (c.userId ? [c.userId] : []))),
      this.repo.guestOwners(
        carts.flatMap((c) => (!c.userId && c.visitorKey ? [c.visitorKey] : [])),
      ),
    ]);
    const users = new Map(accounts.map((u) => [u.id, u]));
    const guests = new Map(owners.map((o) => [o.visitorKey, o] as const));
    return {
      enabled,
      rule,
      last30Days: stats,
      rows: carts.map((c) => {
        const u = c.userId ? users.get(c.userId) : undefined;
        const g = c.visitorKey ? guests.get(c.visitorKey) : undefined;
        const sent = c.reminders.filter(
          (r) => r.cartUpdatedAt.getTime() === c.updatedAt.getTime(),
        );
        return {
          cartId: c.id,
          guest: !c.userId,
          customer: u
            ? { id: u.id, name: u.fullName }
            : g?.user
              ? { id: g.user.id, name: g.user.fullName }
              : null,
          /** A guest known only by an order placed from the same browser. */
          guestContact: g?.order
            ? { name: g.order.customerName, phone: g.order.customerPhone }
            : null,
          lastActivityAt: c.updatedAt,
          items: c.items.reduce((n, i) => n + i.quantity, 0),
          remindersSent: sent.length,
          lastReminderAt:
            sent.map((r) => r.sentAt).sort((a, b) => +b - +a)[0] ?? null,
        };
      }),
      meta: {
        pageNumber,
        pageSize: size,
        totalPages: Math.max(1, Math.ceil(total / size)),
        totalCount: total,
      },
    };
  }
}
