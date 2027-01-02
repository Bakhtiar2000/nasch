import type { OrderStatus } from 'src/generated/prisma';
import { occasionDate } from '../occasion/occasion-rules';

/**
 * What Coco may know about a visitor's journey with the shop (D-117): facts
 * only, decided here. Which line he says, and how often, is the storefront's
 * (`lib/coco/pick.ts`).
 */

/** Where an order is, in the words a customer would use. */
export type OrderStage = 'placed' | 'preparing' | 'onTheWay';

export interface JourneyFacts {
  /** First name, for a signed-in account only (never a guest's order name). */
  name: string | null;
  /** Orders that went ahead (not cancelled or rejected). */
  orders: number;
  /** The newest order still on its way to the customer, unless on hold. */
  active: { number: string; stage: OrderStage } | null;
  /** An order delivered in the last DELIVERED_WINDOW_MS. */
  delivered: {
    number: string;
    /** A product from it the account has not reviewed yet (accounts only). */
    review: string | null;
  } | null;
  /** The account's nearest saved occasion within OCCASION_AHEAD_DAYS. */
  occasion: { key: string; label: string; days: number } | null;
}

export const NO_FACTS: JourneyFacts = {
  name: null,
  orders: 0,
  active: null,
  delivered: null,
  occasion: null,
};

/** "How were they?" is asked within three days of delivery. */
export const DELIVERED_WINDOW_MS = 72 * 60 * 60 * 1000;
/** An occasion is mentioned from a week ahead until the day itself. */
export const OCCASION_AHEAD_DAYS = 7;

export const ENDED: readonly OrderStatus[] = ['CANCELLED', 'REJECTED'];

const STAGES: Partial<Record<OrderStatus, OrderStage>> = {
  PENDING: 'placed',
  CONFIRMED: 'placed',
  PROCESSING: 'preparing',
  PREPARING: 'preparing',
  READY_TO_SHIP: 'preparing',
  SHIPPED: 'onTheWay',
  OUT_FOR_DELIVERY: 'onTheWay',
};

/** Statuses Coco talks about as "on its way to you". */
export const ACTIVE_STATUSES = Object.keys(STAGES) as OrderStatus[];

/**
 * The stage to tell the customer, or null. A held order is being checked by
 * staff (an address, a call): Coco keeps quiet rather than say "on its way".
 */
export function stageOf(status: OrderStatus, held: boolean): OrderStage | null {
  if (held) return null;
  return STAGES[status] ?? null;
}

/** The first word of a full name, capped; null when there is none. */
export function firstName(full: string | null | undefined): string | null {
  const word = full?.trim().split(/\s+/)[0];
  return word ? word.slice(0, 30) : null;
}

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

/**
 * The nearest occasion from `today` (a Dhaka YYYY-MM-DD) to OCCASION_AHEAD_DAYS
 * ahead, the day itself included. `key` changes every year, so each year's
 * occasion is mentioned afresh.
 */
export function nextOccasion(
  list: { id: string; label: string; month: number; day: number }[],
  today: string,
): JourneyFacts['occasion'] {
  const year = Number(today.slice(0, 4));
  let best: JourneyFacts['occasion'] = null;
  for (const o of list) {
    for (const y of [year, year + 1]) {
      const date = occasionDate(o.month, o.day, y);
      if (date < today) continue;
      const days = daysBetween(today, date);
      if (days <= OCCASION_AHEAD_DAYS && (!best || days < best.days))
        best = { key: `${o.id}:${y}`, label: o.label, days };
      break;
    }
  }
  return best;
}
