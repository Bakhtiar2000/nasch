import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Prisma } from 'src/generated/prisma';
import { money, roundMoney, type Money } from 'src/utils/money';
import { bestCampaign, type CampaignRule } from './campaign-price';
import { PricingRepository } from './pricing.repository';
import { jobFailed, jobSucceeded } from 'src/common/metrics';

export interface PricedVariant {
  /** What the customer pays per unit. */
  price: Money;
  /** The struck-through price, only when it is genuinely higher. */
  compareAtPrice: Money | null;
  onSale: boolean;
  /** The campaign that set `price`, if one did. */
  campaign: { id: string; endsAt: Date } | null;
}

const REFRESH_MS = 60_000;

/**
 * The one place a price shown or charged is decided (CLAUDE.md, M-16).
 * Variant price and compare-at, then running campaigns (M-41, D-47). No
 * listing, cart or order ever reads `variant.price` itself.
 *
 * Campaigns are held in memory: every switched-on campaign not yet over,
 * including upcoming ones, so a campaign starts and ends at its exact time
 * without a reload. Changes on this instance reload at once (`refresh`);
 * other instances pick them up within a minute.
 */
@Injectable()
export class PricingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PricingService.name);
  private byProduct = new Map<string, CampaignRule[]>();
  private byCollection = new Map<string, CampaignRule[]>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly repo: PricingRepository) {}

  async onModuleInit() {
    await this.refresh();
    this.timer = setInterval(() => void this.refresh(), REFRESH_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Reload campaigns. A failed load keeps the last good set. */
  async refresh(): Promise<void> {
    try {
      const rows = await this.repo.liveCampaigns(new Date());
      const next = new Map<string, CampaignRule[]>();
      const collections = new Map<string, CampaignRule[]>();
      for (const c of rows) {
        const rule: CampaignRule = {
          id: c.id,
          discountType: c.discountType,
          discountValue: c.discountValue,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
        };
        collections.set(c.collectionId, [
          ...(collections.get(c.collectionId) ?? []),
          rule,
        ]);
        for (const { productId } of c.collection.products)
          next.set(productId, [...(next.get(productId) ?? []), rule]);
      }
      this.byProduct = next;
      this.byCollection = collections;
      jobSucceeded('campaign-prices');
    } catch (e) {
      jobFailed(
        'campaign-prices',
        this.logger,
        e,
        'Campaign price reload failed',
      );
    }
    await this.syncSortPrices();
  }

  /**
   * The listing's price sort key (R-20, D-60): the lowest price a shopper
   * pays right now. A trigger keeps it at the list price; this corrects the
   * products a running campaign covers, variant by variant (a fixed amount
   * off can skip the cheapest variant, so the list minimum is not enough),
   * and puts back the rest. Never throws: a failure leaves the order a
   * minute stale, never a price wrong.
   */
  async syncSortPrices(now: Date = new Date()): Promise<void> {
    try {
      const covered = [...this.byProduct.keys()];
      const rows = covered.length
        ? await this.repo.sortPriceInputs(covered)
        : [];
      const changes = rows.flatMap((r) => {
        if (!r.variants.length) return [];
        const price = r.variants
          .map((v) => this.priceVariant(v, r.id, now).price)
          .reduce((a, b) => (b.lessThan(a) ? b : a));
        return r.sortPrice && price.equals(r.sortPrice)
          ? []
          : [{ id: r.id, price }];
      });
      if (changes.length) await this.repo.setSortPrices(changes);
      await this.repo.resetSortPrices(covered);
      jobSucceeded('sort-prices');
    } catch (e) {
      jobFailed(
        'sort-prices',
        this.logger,
        e,
        'Listing price order not updated',
      );
    }
  }

  /**
   * The campaign running on a collection now, for its landing page: the one
   * ending soonest if several overlap.
   */
  runningOn(collectionId: string, now: Date = new Date()): CampaignRule | null {
    const running = (this.byCollection.get(collectionId) ?? []).filter(
      (r) => r.startsAt <= now && r.endsAt > now,
    );
    running.sort((a, b) => a.endsAt.getTime() - b.endsAt.getTime());
    return running[0] ?? null;
  }

  priceVariant(
    variant: {
      price: Prisma.Decimal | string | number;
      compareAtPrice?: Prisma.Decimal | string | number | null;
    },
    productId: string,
    now: Date = new Date(),
  ): PricedVariant {
    const base = roundMoney(money(variant.price));
    const compare =
      variant.compareAtPrice != null
        ? roundMoney(money(variant.compareAtPrice))
        : null;
    const best = bestCampaign(base, this.byProduct.get(productId) ?? [], now);
    if (best) {
      // Struck through: the higher of what it costs today and the old price.
      const was = compare && compare.greaterThan(base) ? compare : base;
      return {
        price: best.price,
        compareAtPrice: was,
        onSale: true,
        campaign: { id: best.rule.id, endsAt: best.rule.endsAt },
      };
    }
    const onSale = compare !== null && compare.greaterThan(base);
    return {
      price: base,
      compareAtPrice: onSale ? compare : null,
      onSale,
      campaign: null,
    };
  }
}
