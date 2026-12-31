import { z } from "zod";
import { normalisePhone } from "../auth.schema";

/**
 * Console blocklist forms (M-59, D-92). Mirrors BlockFromOrderDto and
 * BlockPhoneDto; the API checks again.
 */
export type BlockKind = "PHONE" | "ADDRESS" | "DEVICE";

export const BLOCK_KINDS: { kind: BlockKind; label: string }[] = [
  { kind: "PHONE", label: "Phone number" },
  { kind: "ADDRESS", label: "Delivery address" },
  { kind: "DEVICE", label: "Browser it was ordered from" },
];

export const kindLabel = (k: string) =>
  BLOCK_KINDS.find((b) => b.kind === k)?.label ?? k;

const reason = z
  .string()
  .trim()
  .min(3, "Say why, for whoever reads it later")
  .max(300, "Keep the reason under 300 characters");

export const blockFromOrderSchema = z.object({
  kinds: z
    .array(z.enum(["PHONE", "ADDRESS", "DEVICE"]))
    .min(1, "Choose what to block"),
  reason,
});

export const blockPhoneSchema = z.object({
  phone: z
    .string()
    .refine(
      (v) => normalisePhone(v) !== null,
      "A Bangladesh mobile number, like 01712345678",
    )
    .transform((v) => normalisePhone(v)!),
  reason,
});
