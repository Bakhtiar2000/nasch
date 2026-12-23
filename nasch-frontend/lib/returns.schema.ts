import { z } from "zod";

/** Mirrors the backend's OpenReturnDto; eligibility is decided by the backend. */
export const CUSTOMER_REASONS = [
  "DAMAGED",
  "WRONG_ITEM",
  "NOT_AS_DESCRIBED",
  "CHANGED_MIND",
] as const;

export const returnRequestSchema = z.object({
  reason: z.enum(CUSTOMER_REASONS, { message: "required" }),
  note: z.string().trim().max(500),
  quantities: z.record(z.string(), z.number().int().min(0)),
});
export type ReturnRequestValues = z.infer<typeof returnRequestSchema>;

/** The lines to send: only those with a quantity, capped by what may still come back. */
export function returnLines(
  values: ReturnRequestValues,
  max: Record<string, number>,
): { orderItemId: string; quantity: number }[] | null {
  const lines = Object.entries(values.quantities)
    .filter(([, q]) => q > 0)
    .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
  if (lines.length === 0) return null;
  if (lines.some((l) => l.quantity > (max[l.orderItemId] ?? 0))) return null;
  return lines;
}
