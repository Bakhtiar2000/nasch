import { toCheckoutBody, type CheckoutValues } from "@/lib/checkout.schema";

/** Where an order taken in the console came from (M-66, D-97). */
export const ORDER_CHANNELS = [
  { value: "PHONE", label: "Phone call" },
  { value: "MESSENGER", label: "Facebook Messenger" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "WALK_IN", label: "In the shop" },
  { value: "OTHER", label: "Other" },
] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number]["value"];

export interface StaffLine {
  variantId: string;
  /** Product and options, for the form only. */
  label: string;
  /** Price shown when picked; the API prices the order again. */
  price: string;
  quantity: number;
}

export const MAX_LINES = 50;
export const MAX_QUANTITY = 999;

/** Adds an item, or one more of it when it is already listed. */
export function addLine(lines: StaffLine[], line: StaffLine): StaffLine[] {
  const i = lines.findIndex((l) => l.variantId === line.variantId);
  if (i === -1) return [...lines, line];
  return lines.map((l, j) =>
    j === i
      ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + line.quantity) }
      : l,
  );
}

/** Why the items cannot be sent yet, or null. */
export function linesProblem(lines: StaffLine[]): string | null {
  if (!lines.length) return "Add at least one item.";
  if (lines.length > MAX_LINES) return `At most ${MAX_LINES} different items.`;
  if (
    lines.some(
      (l) =>
        !Number.isInteger(l.quantity) ||
        l.quantity < 1 ||
        l.quantity > MAX_QUANTITY,
    )
  )
    return `Each quantity must be between 1 and ${MAX_QUANTITY}.`;
  return null;
}

/** The request body: the checkout body plus the channel and the items. */
export function staffOrderBody(
  v: CheckoutValues,
  channel: OrderChannel,
  lines: StaffLine[],
) {
  return {
    ...toCheckoutBody(v),
    channel,
    lines: lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
  };
}
