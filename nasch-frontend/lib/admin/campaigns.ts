import { z } from "zod";

/**
 * Campaign times are Dhaka wall-clock times whatever the browser's zone:
 * a sale that starts "at 10:00" starts at 10:00 in Bangladesh (UTC+6, no DST).
 */
const DHAKA_MS = 6 * 3_600_000;

/** ISO instant → value for `<input type="datetime-local">`, in Dhaka time. */
export function toDhakaInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  return new Date(t + DHAKA_MS).toISOString().slice(0, 16);
}

/** `datetime-local` value read as Dhaka time → ISO instant, or null. */
export function fromDhakaInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const t = Date.parse(`${value}:00+06:00`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export const MAX_DAYS = 92;

export const campaignSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Give it a name")
      .max(80, "At most 80 characters"),
    collectionId: z.string().min(1, "Choose a collection"),
    discountType: z.enum(["PERCENT", "FIXED"]),
    discountValue: z.coerce.number({ message: "Enter a number" }),
    startsAt: z.string().min(1, "When does it start?"),
    endsAt: z.string().min(1, "When does it end?"),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.discountType === "PERCENT") {
      if (
        !Number.isInteger(v.discountValue) ||
        v.discountValue < 1 ||
        v.discountValue > 90
      )
        ctx.addIssue({
          code: "custom",
          path: ["discountValue"],
          message: "A whole percentage from 1 to 90",
        });
    } else if (
      !(v.discountValue > 0) ||
      Math.round(v.discountValue * 100) !== v.discountValue * 100
    )
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "An amount above 0, at most 2 decimals",
      });
    const s = fromDhakaInput(v.startsAt);
    const e = fromDhakaInput(v.endsAt);
    if (!s)
      ctx.addIssue({
        code: "custom",
        path: ["startsAt"],
        message: "Pick a start",
      });
    if (!e)
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "Pick an end",
      });
    if (s && e) {
      const span = Date.parse(e) - Date.parse(s);
      if (span <= 0)
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "The end must be after the start",
        });
      else if (span > MAX_DAYS * 86_400_000)
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: `At most ${MAX_DAYS} days`,
        });
    }
  });
export type CampaignValues = z.input<typeof campaignSchema>;

/** The request body for what the form holds (already validated). */
export function toCampaignBody(v: z.output<typeof campaignSchema>) {
  return {
    name: v.name,
    collectionId: v.collectionId,
    discountType: v.discountType,
    discountValue: v.discountValue,
    startsAt: fromDhakaInput(v.startsAt)!,
    endsAt: fromDhakaInput(v.endsAt)!,
    isActive: v.isActive,
  };
}
