import type { Permission } from 'src/main/team/permissions';

/**
 * What the console home and the menu badges count (D-109), and who may see
 * each part. A part is computed only for a caller whose own permissions cover
 * the page it links to, so the summary never tells anyone more than those
 * pages would.
 */
export const SUMMARY_PARTS = {
  orders: 'orders.view',
  returns: 'returns.manage',
  stock: 'inventory.view',
  moderation: 'reviews.moderate',
  leads: 'crm.manage',
  today: 'reports.view',
} as const satisfies Record<string, Permission>;

export type SummaryPart = keyof typeof SUMMARY_PARTS;

/** Lots expiring within this many days are counted; the Lots page opens on the same window. */
export const EXPIRY_WINDOW_DAYS = 14;

/** The parts this caller may see, from the permissions `AuthGuard` loaded. */
export function partsFor(
  permissions: readonly string[] | undefined,
): SummaryPart[] {
  const held = new Set(permissions ?? []);
  return (Object.keys(SUMMARY_PARTS) as SummaryPart[]).filter((k) =>
    held.has(SUMMARY_PARTS[k]),
  );
}

export interface ConsoleSummary {
  orders?: {
    /** Placed and waiting for a person to confirm them, not on hold. */
    toConfirm: number;
    /** On hold (duplicate, risk or staff), whatever their status. */
    held: number;
    /** Cash on delivery, delivered, cash not yet recorded. */
    cashToCollect: number;
  };
  returns?: { requested: number };
  stock?: { low: number; expiringLots: number; expiryWindowDays: number };
  moderation?: { reviews: number; questions: number };
  leads?: { new: number };
  /** Today in Dhaka, by the report's own definitions (money received, not placed). */
  today?: { day: string; ordersPlaced: number; moneyReceived: string };
}
