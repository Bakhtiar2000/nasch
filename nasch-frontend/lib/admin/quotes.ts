import {
  staffOrderBody,
  type OrderChannel,
  type StaffLine,
} from "./staff-order";
import type { CheckoutValues } from "@/lib/checkout.schema";

/** Mirrors the backend's CreateQuoteDto (M-71, D-103). */
export const MAX_QUOTE_DISCOUNT = 50;
export const MAX_VALID_DAYS = 60;
export const DEFAULT_VALID_DAYS = 14;
export const QUOTE_NOTE_MAX = 1000;

export type QuoteStatus = "OPEN" | "ORDERED" | "WITHDRAWN";

export interface QuoteView {
  id: string;
  ref: string;
  number: number;
  leadId: string;
  status: QuoteStatus;
  discountPercent: number;
  subtotal: string;
  discountTotal: string;
  total: string;
  currency: string;
  /** The last Dhaka day it can be ordered. */
  validUntil: string;
  note: string | null;
  createdAt: string;
  lead: {
    number: number;
    name: string;
    company: string | null;
    phone: string;
    email: string | null;
  };
  order: { id: string; orderNumber: string } | null;
  lines: {
    variantId: string;
    productName: string;
    variantName: string | null;
    sku: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }[];
}

/** Why the quote form cannot be sent yet, or null. */
export function quoteProblem(
  discount: number,
  validDays: number,
): string | null {
  if (
    !Number.isInteger(discount) ||
    discount < 0 ||
    discount > MAX_QUOTE_DISCOUNT
  )
    return `The discount is a whole percent from 0 to ${MAX_QUOTE_DISCOUNT}.`;
  if (
    !Number.isInteger(validDays) ||
    validDays < 1 ||
    validDays > MAX_VALID_DAYS
  )
    return `A quote is valid for 1 to ${MAX_VALID_DAYS} days.`;
  return null;
}

export function quoteBody(
  lines: StaffLine[],
  discountPercent: number,
  validDays: number,
  note: string,
) {
  return {
    lines: lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
    discountPercent,
    validDays,
    ...(note.trim() ? { note: note.trim() } : {}),
  };
}

/** Ordering a quote: the console order body without items or coupon (the quote is both). */
export function quoteOrderBody(v: CheckoutValues, channel: OrderChannel) {
  const body: Record<string, unknown> = staffOrderBody(v, channel, []);
  delete body.lines;
  delete body.couponCode;
  return body;
}

/** "+8801711000000" → "01711000000", for the order form. */
export const localPhone = (e164: string) => e164.replace(/^\+88/, "");

export const isExpired = (q: Pick<QuoteView, "validUntil">, nowMs: number) =>
  new Date(nowMs + 6 * 3_600_000).toISOString().slice(0, 10) > q.validUntil;
