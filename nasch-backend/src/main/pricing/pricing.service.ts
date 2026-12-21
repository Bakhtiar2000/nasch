import { Injectable } from '@nestjs/common';
import type { Prisma } from 'src/generated/prisma';
import { money, roundMoney, type Money } from 'src/utils/money';

export interface PricedVariant {
  /** What the customer pays per unit. */
  price: Money;
  /** The struck-through price, only when it is genuinely higher. */
  compareAtPrice: Money | null;
  onSale: boolean;
}

/**
 * The one place a price shown or charged is decided (CLAUDE.md, M-16).
 * Phase 2 prices from the variant; campaigns, sale windows and coupons plug in
 * here in Phase 3, so no listing, cart or order ever reads `variant.price`.
 */
@Injectable()
export class PricingService {
  priceVariant(variant: {
    price: Prisma.Decimal | string | number;
    compareAtPrice?: Prisma.Decimal | string | number | null;
  }): PricedVariant {
    const price = roundMoney(money(variant.price));
    const compare =
      variant.compareAtPrice != null
        ? roundMoney(money(variant.compareAtPrice))
        : null;
    const onSale = compare !== null && compare.greaterThan(price);
    return { price, compareAtPrice: onSale ? compare : null, onSale };
  }
}
