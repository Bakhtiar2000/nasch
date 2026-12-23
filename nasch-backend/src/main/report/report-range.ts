import {
  addDays,
  dhakaDate,
  dhakaDayStart,
  isIsoDate,
} from 'src/common/dhaka-time';

export const MAX_DAYS = 366;
export const DEFAULT_DAYS = 30;

export interface ReportRange {
  from: string;
  to: string;
  /** UTC instants: [start, end). */
  start: Date;
  end: Date;
  days: string[];
}

/**
 * A reporting range in Dhaka calendar days, both ends included. Missing ends
 * default to the last 30 days up to today. Returns a reason when it cannot.
 */
export function reportRange(
  q: { from?: string; to?: string },
  now: Date,
): ReportRange | { problem: string } {
  if (q.from !== undefined && !isIsoDate(q.from))
    return { problem: 'Use a date like 2026-12-01 for "from"' };
  if (q.to !== undefined && !isIsoDate(q.to))
    return { problem: 'Use a date like 2026-12-31 for "to"' };
  const to = q.to ?? dhakaDate(now);
  const from = q.from ?? addDays(to, -(DEFAULT_DAYS - 1));
  if (from > to) return { problem: '"from" must not be after "to"' };
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    days.push(d);
    if (days.length > MAX_DAYS)
      return { problem: `A report covers at most ${MAX_DAYS} days` };
  }
  return {
    from,
    to,
    start: dhakaDayStart(from),
    end: dhakaDayStart(addDays(to, 1)),
    days,
  };
}

/** Share as a percentage with one decimal, or null when there is no base. */
export const rate = (part: number, whole: number): number | null =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

/**
 * What each number means. Shown next to the number in the console, kept here
 * beside the queries that compute them so the two cannot drift apart.
 */
export const DEFINITIONS = {
  ordersPlaced:
    'Orders placed in the period, whatever happened to them later (Dhaka days, by time placed).',
  ordersCancelled:
    'Of the orders placed in the period, how many are now cancelled or refused.',
  orderValue:
    'Total of the orders placed in the period that are not cancelled or refused. Not money received.',
  averageOrderValue:
    'Order value divided by the orders placed that are not cancelled or refused.',
  moneyReceived:
    'Payments recorded as paid in the period (cash on delivery counts when the cash is recorded), less refunds completed in the period. This is revenue.',
  refunds: 'Refunds completed in the period.',
  paidOrders: 'Orders whose payment was recorded as paid in the period.',
  delivered: 'Orders first marked delivered in the period.',
  newCustomers:
    'Customer accounts opened in the period (guest checkouts are not accounts). Not filtered by source.',
  funnelVisitors:
    'Browsers that viewed a page. Browsers with Global Privacy Control or Do Not Track, and crawlers, are not counted.',
  funnelOrders:
    'Orders placed in the period; then, of those, how many have been paid and delivered so far. Visitors are browsers, orders are orders: the conversion rate compares the two.',
  source:
    'Where the customer last came from before ordering (UTM, else the referring site, else direct). "(unknown)" means the order carried no attribution. Money received is by payment date, less refunds, like the headline figure.',
} as const;
