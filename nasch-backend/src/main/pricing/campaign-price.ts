import type { CampaignDiscountType } from 'src/generated/prisma';
import {
  money,
  percentageOf,
  roundMoney,
  type Money,
  type MoneyInput,
} from 'src/utils/money';

/** A running-or-upcoming campaign as the price cache holds it. */
export interface CampaignRule {
  id: string;
  discountType: CampaignDiscountType;
  discountValue: MoneyInput;
  startsAt: Date;
  endsAt: Date;
}

/**
 * The unit price under one campaign, rounded once. Null when the campaign
 * would make the item free or cost less than nothing: a fixed amount off a
 * cheaper variant does not apply to it.
 */
export function campaignPrice(base: Money, rule: CampaignRule): Money | null {
  const off =
    rule.discountType === 'PERCENT'
      ? percentageOf(base, rule.discountValue)
      : money(rule.discountValue);
  const price = roundMoney(base.minus(off));
  return price.greaterThan(0) && price.lessThan(base) ? price : null;
}

/**
 * Of the campaigns running at `now` (start inclusive, end exclusive), the one
 * that gives the customer the lowest price. Ties go to the lower id, so the
 * answer never depends on load order.
 */
export function bestCampaign(
  base: Money,
  rules: readonly CampaignRule[],
  now: Date,
): { price: Money; rule: CampaignRule } | null {
  let best: { price: Money; rule: CampaignRule } | null = null;
  for (const rule of rules) {
    if (rule.startsAt > now || rule.endsAt <= now) continue;
    const price = campaignPrice(base, rule);
    if (!price) continue;
    if (
      !best ||
      price.lessThan(best.price) ||
      (price.equals(best.price) && rule.id < best.rule.id)
    )
      best = { price, rule };
  }
  return best;
}
