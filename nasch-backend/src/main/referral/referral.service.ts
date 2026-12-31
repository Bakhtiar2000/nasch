import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from 'src/generated/prisma';
import { runJob } from 'src/common/metrics';
import { runsSchedulers } from 'src/common/schedulers';
import { customerKey } from 'src/main/coupon/coupon-rules';
import { NotificationService } from 'src/main/notification/notification.service';
import { REFERRAL_REWARD } from 'src/main/notification/notification-templates';
import { spokenDate } from 'src/main/occasion/occasion-rules';
import { SettingService } from 'src/main/setting/setting.service';
import { firstName } from 'src/main/stock-alert/stock-alert-rules';
import {
  REFERRAL_PREFIX,
  REWARD_HOLD_DAYS,
  REWARD_PREFIX,
  codeWithPrefix,
  dhakaMonthStart,
  rewardExpiry,
  rewardOutcome,
} from './referral-rules';
import { ReferralRepository } from './referral.repository';

const SWEEP_MS = 60 * 60_000;
const FIRST_RUN_DELAY_MS = 5 * 60_000;
const DAY_MS = 86_400_000;

const taka = (v: Prisma.Decimal | number) =>
  '৳' +
  new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(
    Number(v),
  );

/**
 * The referral programme (M-73, D-105). A customer's code is a coupon that
 * takes a percentage off a friend's first order; when that order has been
 * delivered and kept for a few days, the customer gets a single-use coupon.
 * Money moves only through coupons, so prices still come from one place.
 */
@Injectable()
export class ReferralService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ReferralService.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;

  constructor(
    private readonly repo: ReferralRepository,
    private readonly notifications: NotificationService,
    private readonly settings: SettingService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    // Tests drive `sweep` themselves.
    if (this.config.get<string>('NOTIFICATIONS_SWEEP') === 'off') return;
    if (!runsSchedulers(this.config)) return;
    const run = () =>
      void runJob('referral-rewards', this.logger, () => this.sweep());
    this.first = setTimeout(run, FIRST_RUN_DELAY_MS);
    this.timer = setInterval(run, SWEEP_MS);
    this.first.unref();
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  private base() {
    return this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
  }

  /** The caller's code, its terms today and what it has earned. */
  async mine(userId: string) {
    const [enabled, percent, maxDiscount, reward, minimum, code] =
      await Promise.all([
        this.settings.get<boolean>('referral.enabled'),
        this.settings.get<number>('referral.refereePercent'),
        this.settings.get<number>('referral.refereeMaxDiscount'),
        this.settings.get<number>('referral.rewardAmount'),
        this.settings.get<number>('referral.rewardMinSubtotal'),
        this.repo.codeOf(userId),
      ]);
    const [rewards, pending] = code
      ? await Promise.all([
          this.repo.rewards(userId),
          this.repo.pending(userId),
        ])
      : [[], 0];
    const now = Date.now();
    return {
      enabled,
      code: code?.code ?? null,
      link: code
        ? `${this.base()}/?ref=${encodeURIComponent(code.code)}`
        : null,
      percent,
      maxDiscount: maxDiscount || null,
      reward,
      rewardMinSubtotal: minimum || null,
      holdDays: REWARD_HOLD_DAYS,
      pending,
      rewards: rewards.map((r) => ({
        id: r.id,
        amount: r.amount,
        createdAt: r.createdAt,
        code: r.coupon?.code ?? null,
        endsAt: r.coupon?.endsAt ?? null,
        state: r.coupon?.usedCount
          ? ('USED' as const)
          : r.coupon?.endsAt && r.coupon.endsAt.getTime() < now
            ? ('EXPIRED' as const)
            : ('READY' as const),
      })),
    };
  }

  /** Give the caller a code (once; asking again returns the same one). */
  async join(userId: string) {
    if (!(await this.settings.get<boolean>('referral.enabled')))
      throw new HttpException(
        'The referral programme is not running right now',
        HttpStatus.CONFLICT,
      );
    if (!(await this.repo.codeOf(userId))) {
      let made: { code: string } | null = null;
      for (let i = 0; i < 5 && !made; i++)
        made = await this.repo.createCode(
          userId,
          codeWithPrefix(REFERRAL_PREFIX),
        );
      if (!made) throw new Error('Could not make a unique referral code');
    }
    return this.mine(userId);
  }

  /**
   * Settle every referred order delivered at least REWARD_HOLD_DAYS ago and
   * still delivered (not returned). Safe to run often and on several
   * instances: each order is settled once, under a lock. Returns how many
   * rewards were paid.
   */
  async sweep(now = new Date()): Promise<number> {
    const rows = await this.repo.candidates(
      new Date(now.getTime() - REWARD_HOLD_DAYS * DAY_MS),
    );
    if (!rows.length) return 0;
    const [amount, minimum, cap] = await Promise.all([
      this.settings.get<number>('referral.rewardAmount'),
      this.settings.get<number>('referral.rewardMinSubtotal'),
      this.settings.get<number>('referral.rewardsPerMonth'),
    ]);
    const monthStart = dhakaMonthStart(now);
    const expiry = rewardExpiry(now);
    let paid = 0;
    for (const c of rows) {
      const r = await this.repo.settle(
        c,
        customerKey(c.customerPhone),
        (f) => rewardOutcome({ ...f, monthlyCap: cap }),
        monthStart,
        () => ({
          code: codeWithPrefix(REWARD_PREFIX),
          value: new Prisma.Decimal(amount),
          minSubtotal: minimum ? new Prisma.Decimal(minimum) : null,
          endsAt: expiry.endsAt,
        }),
      );
      if (!r?.coupon || !r.referrer) continue;
      paid++;
      const { referrer, coupon } = r;
      const channel = referrer.phone ? 'SMS' : referrer.email ? 'EMAIL' : null;
      if (!channel) continue;
      // About the customer's own reward, not an offer: no consent needed.
      await this.notifications.notify({
        key: `referral:${c.orderId}`,
        channel,
        to: channel === 'SMS' ? referrer.phone! : referrer.email!,
        template: REFERRAL_REWARD,
        locale: 'en',
        data: {
          name: firstName(referrer.fullName),
          amount: taka(coupon.value),
          code: coupon.code,
          until: spokenDate(expiry.day),
          minimum: coupon.minSubtotal ? taka(coupon.minSubtotal) : null,
          link: `${this.base()}/shop`,
        },
      });
    }
    if (paid) this.logger.log(`Referral rewards: ${paid} paid`);
    return paid;
  }
}
