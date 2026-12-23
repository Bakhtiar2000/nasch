/**
 * M-39: customer segments are computed by rule on every read, never stored,
 * so they can't go stale. The SQL in `customer.repository.ts` evaluates them;
 * these are the definitions and the cut-off dates it is given.
 *
 * "Orders" means orders that were not cancelled or refused. "Spent" is money
 * received: payments PAID less refunds COMPLETED (the revenue rule).
 */
export const SEGMENTS = [
  'new',
  'returning',
  'frequent',
  'high_value',
  'at_risk',
  'inactive',
  'abandoned_cart',
  'failed_delivery',
] as const;
export type SegmentKey = (typeof SEGMENTS)[number];

export const isSegment = (v: unknown): v is SegmentKey =>
  typeof v === 'string' && (SEGMENTS as readonly string[]).includes(v);

export interface SegmentRule {
  newWithinDays: number;
  highValueMinSpend: number;
  frequentMinOrders: number;
  frequentWithinDays: number;
  atRiskAfterDays: number;
  inactiveAfterDays: number;
  /** A basket counts as abandoned once untouched this long (M-38's rule). */
  abandonedAfterHours: number;
}

export interface SegmentCutoffs {
  newFrom: Date;
  frequentFrom: Date;
  frequentMinOrders: number;
  highValueMinSpend: number;
  /** Last order before this and on/after `inactiveBefore` → at risk. */
  atRiskBefore: Date;
  inactiveBefore: Date;
  abandonedBefore: Date;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;

/**
 * The dates the rules compare against. If at-risk is set at or past inactive,
 * at-risk is empty rather than overlapping inactive: a customer is never both.
 */
export function segmentCutoffs(rule: SegmentRule, now: Date): SegmentCutoffs {
  const t = now.getTime();
  const atRisk = Math.min(rule.atRiskAfterDays, rule.inactiveAfterDays);
  return {
    newFrom: new Date(t - rule.newWithinDays * DAY),
    frequentFrom: new Date(t - rule.frequentWithinDays * DAY),
    frequentMinOrders: rule.frequentMinOrders,
    highValueMinSpend: rule.highValueMinSpend,
    atRiskBefore: new Date(t - atRisk * DAY),
    inactiveBefore: new Date(t - rule.inactiveAfterDays * DAY),
    abandonedBefore: new Date(t - rule.abandonedAfterHours * HOUR),
  };
}

export const TAG_MAX = 40;

/** A tag's display name (trimmed, inner spaces collapsed) and unique key. */
export function tagName(raw: string): { name: string; key: string } | null {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name || name.length > TAG_MAX) return null;
  return { name, key: name.toLowerCase() };
}
