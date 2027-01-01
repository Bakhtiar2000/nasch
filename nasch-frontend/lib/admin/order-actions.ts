import type { ConfirmRequest } from "../confirm";

/**
 * What the customer is told when an order moves (the API's
 * `templateForStatus`): these statuses send an SMS or email through the
 * outbox. The rest are kitchen steps nobody outside hears about.
 */
const CUSTOMER_HEARS: Record<string, string> = {
  CONFIRMED: "The customer gets a message that the order is confirmed.",
  SHIPPED: "The customer gets a message that the order is on its way.",
  OUT_FOR_DELIVERY:
    "The customer gets a message that the order is out for delivery today.",
  DELIVERED: "The customer gets a message that the order was delivered.",
  CANCELLED:
    "The customer gets a message that the order is cancelled. Stock and kitchen time are released.",
  REJECTED:
    "The customer gets a message that the order could not be accepted. Stock and kitchen time are released.",
};

/** Statuses that end an order: shown apart, in the warning colour. */
export const ENDING = new Set(["CANCELLED", "REJECTED"]);

const phrase = (status: string) => status.toLowerCase().replace(/_/g, " ");

/**
 * The question to ask before moving one or more orders (D-109), or null when
 * the move tells nobody and can simply be made again.
 */
export function statusConfirm(
  status: string,
  what: string,
): ConfirmRequest | null {
  const heard = CUSTOMER_HEARS[status];
  if (!heard) return null;
  if (status === "CANCELLED")
    return {
      title: `Cancel ${what}?`,
      body: heard,
      confirmLabel: "Cancel order",
      cancelLabel: "Keep it",
      tone: "danger",
    };
  if (status === "REJECTED")
    return {
      title: `Reject ${what}?`,
      body: heard,
      confirmLabel: "Reject order",
      cancelLabel: "Keep it",
      tone: "danger",
    };
  return {
    title: `Mark ${what} as ${phrase(status)}?`,
    body: `${heard} This cannot be unsent.`,
    confirmLabel: `Mark as ${phrase(status)}`,
  };
}

/** Plural-aware "the customers" wording for a bulk move. */
export function bulkStatusConfirm(
  status: string,
  count: number,
): ConfirmRequest | null {
  const one = statusConfirm(
    status,
    count === 1 ? "1 order" : `${count} orders`,
  );
  if (!one || count === 1) return one;
  return {
    ...one,
    body: one.body?.replace(
      /^The customer gets a message/,
      "Each customer gets a message",
    ),
  };
}
