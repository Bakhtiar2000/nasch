import { isIsoDate } from 'src/common/dhaka-time';

/**
 * Order filters and saved queues (M-23, D-59). A queue is a named set of the
 * same filters the order list takes, shared by the team; its count is
 * computed on every read, so it is never stale.
 */
export const MAX_QUEUES = 20;
export const QUEUE_NAME_MAX = 60;
/** The widest placed-date window a filter may take, in days. */
export const MAX_FILTER_DAYS = 366;

export const FILTER_KEYS = [
  'status',
  'held',
  'risk',
  'searchTerm',
  'paymentStatus',
  'paymentMethod',
  'districtId',
  'from',
  'to',
  'minTotal',
  'maxTotal',
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type OrderFilter = Partial<Record<FilterKey, string | boolean>>;

/** Taka with at most two decimals, as text (money never goes through a float). */
export const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

/**
 * The filter as stored and compared: only known keys, no empty values, and
 * `held` only when true. Two filters that select the same orders the same
 * way come out equal.
 */
export function normalizeFilter(raw: Record<string, unknown>): OrderFilter {
  const out: OrderFilter = {};
  for (const k of FILTER_KEYS) {
    const v = raw[k];
    if (k === 'held') {
      if (v === true) out.held = true;
      continue;
    }
    if (typeof v === 'string' && v.trim() !== '') out[k] = v.trim();
  }
  return out;
}

/** What the DTO cannot see on its own: ranges in order, and not too wide. */
export function filterProblem(f: OrderFilter): string | null {
  const { from, to, minTotal, maxTotal } = f;
  for (const d of [from, to])
    if (d !== undefined && !isIsoDate(d))
      return 'Dates are YYYY-MM-DD calendar days';
  if (typeof from === 'string' && typeof to === 'string') {
    if (from > to) return 'The first day must not be after the last';
    const days =
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        86_400_000 +
      1;
    if (days > MAX_FILTER_DAYS) return `Choose at most ${MAX_FILTER_DAYS} days`;
  }
  if (
    typeof minTotal === 'string' &&
    typeof maxTotal === 'string' &&
    compareAmount(minTotal, maxTotal) > 0
  )
    return 'The lowest total must not be above the highest';
  return null;
}

/** Compares two AMOUNT strings exactly (no float). */
export function compareAmount(a: string, b: string): number {
  const cents = (s: string) => {
    const [whole, frac = ''] = s.split('.');
    return BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0'));
  };
  const d = cents(a) - cents(b);
  return d === 0n ? 0 : d > 0n ? 1 : -1;
}

/** The key a queue's name is unique by: trimmed, spaces collapsed, lower case. */
export const queueNameKey = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();
