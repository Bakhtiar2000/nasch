import { add, money, ZERO, type Money } from 'src/utils/money';
import { rate } from './report-range';

/**
 * Delivery outcomes (M-62, D-95): of the parcels that left in a period, how
 * many reached the customer, how many came back undelivered, and how many
 * are still out — overall and by district, risk level, first-or-repeat
 * customer and payment method. Aggregates only.
 */
export type Outcome = 'DELIVERED' | 'FAILED' | 'OPEN';
export type RiskBand = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

/** One group of orders from the query, all sharing these traits. */
export interface OutcomeRow {
  district: string;
  risk: RiskBand;
  repeat: boolean;
  method: string;
  outcome: Outcome;
  orders: number;
  value: Money | string | number | null;
}

export interface OutcomeFigures {
  dispatched: number;
  delivered: number;
  failed: number;
  open: number;
  /** Failed out of delivered + failed (open parcels are not decided yet). */
  failureRate: number | null;
  /** Order value of the parcels that came back (Decimal, sent as a string). */
  failedValue: Money;
}

export interface OutcomeGroup extends OutcomeFigures {
  key: string;
  label: string;
}

const empty = () => ({
  dispatched: 0,
  delivered: 0,
  failed: 0,
  open: 0,
  failedValue: ZERO,
});
type Acc = ReturnType<typeof empty>;

function addRow(acc: Acc, r: OutcomeRow) {
  acc.dispatched += r.orders;
  if (r.outcome === 'DELIVERED') acc.delivered += r.orders;
  else if (r.outcome === 'FAILED') {
    acc.failed += r.orders;
    acc.failedValue = add(acc.failedValue, money(r.value ?? 0));
  } else acc.open += r.orders;
}

const figures = (a: Acc): OutcomeFigures => ({
  dispatched: a.dispatched,
  delivered: a.delivered,
  failed: a.failed,
  open: a.open,
  failureRate: rate(a.failed, a.delivered + a.failed),
  failedValue: a.failedValue,
});

const RISK_LABEL: Record<RiskBand, string> = {
  HIGH: 'High risk',
  MEDIUM: 'Medium risk',
  LOW: 'Low risk',
  NONE: 'Not scored',
};
const RISK_ORDER: RiskBand[] = ['HIGH', 'MEDIUM', 'LOW', 'NONE'];

const METHOD_LABEL: Record<string, string> = {
  COD: 'Cash on delivery',
  SSLCOMMERZ: 'Card / SSLCommerz',
  BKASH: 'bKash',
  NAGAD: 'Nagad',
};

function groupBy(
  rows: OutcomeRow[],
  keyOf: (r: OutcomeRow) => string,
  labelOf: (key: string) => string,
): OutcomeGroup[] {
  const m = new Map<string, Acc>();
  for (const r of rows) {
    const k = keyOf(r);
    const acc = m.get(k) ?? empty();
    addRow(acc, r);
    m.set(k, acc);
  }
  return [...m.entries()].map(([key, acc]) => ({
    key,
    label: labelOf(key),
    ...figures(acc),
  }));
}

/** Most failures first, then most parcels: where the trouble is. */
const byTrouble = (a: OutcomeGroup, b: OutcomeGroup) =>
  b.failed - a.failed ||
  b.dispatched - a.dispatched ||
  a.label.localeCompare(b.label);

export function rollUp(rows: OutcomeRow[]) {
  const all = empty();
  for (const r of rows) addRow(all, r);
  return {
    totals: figures(all),
    byDistrict: groupBy(
      rows,
      (r) => r.district,
      (k) => k,
    ).sort(byTrouble),
    byRisk: groupBy(
      rows,
      (r) => r.risk,
      (k) => RISK_LABEL[k as RiskBand],
    ).sort(
      (a, b) =>
        RISK_ORDER.indexOf(a.key as RiskBand) -
        RISK_ORDER.indexOf(b.key as RiskBand),
    ),
    byCustomer: groupBy(
      rows,
      (r) => (r.repeat ? 'REPEAT' : 'FIRST'),
      (k) => (k === 'REPEAT' ? 'Ordered before' : 'First order'),
    ).sort((a, b) => a.key.localeCompare(b.key)),
    byPayment: groupBy(
      rows,
      (r) => r.method,
      (k) => METHOD_LABEL[k] ?? k,
    ).sort(byTrouble),
  };
}

export const DELIVERY_DEFINITIONS = {
  dispatched:
    'Orders that left the shop in the period (first marked shipped, out for delivery or delivered; Dhaka days).',
  delivered: 'Of those, how many have been marked delivered so far.',
  failed:
    'Of those, how many came back undelivered (a failed-delivery return was opened: refused at the door, unreachable, wrong address).',
  open: 'Still out: neither delivered nor returned yet.',
  failureRate:
    'Failed out of delivered plus failed. Parcels still out are left out until they are decided.',
  failedValue:
    'Order value of the parcels that came back. The cost to the shop is the delivery both ways plus anything that could not be resold.',
  risk: 'The risk score the order got when it was placed (D-91). Only cash orders are scored.',
  customer:
    'First order: no earlier order from the same phone number. Ordered before: at least one.',
} as const;
