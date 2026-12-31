import { z } from "zod";

/**
 * Mirrors the backend's CreateOccasionDto (D-100). Messages are keys into
 * `messages.occasions.errors`.
 */
export const OCCASION_LABEL_MAX = 60;
export const MAX_OCCASIONS = 10;
export const DAYS_BEFORE = [1, 2, 3, 5, 7, 10, 14] as const;

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** 29 February is allowed (sent on the 28th off leap years); 31 April is not. */
export const daysIn = (month: number) => DAYS_IN_MONTH[month - 1] ?? 31;

export const occasionSchema = z
  .object({
    label: z
      .string()
      .transform((v) => v.replace(/\s+/g, " ").trim())
      .pipe(z.string().min(1, "label").max(OCCASION_LABEL_MAX, "labelLong")),
    month: z.number().int().min(1, "month").max(12, "month"),
    day: z.number().int().min(1, "day").max(31, "day"),
    daysBefore: z.number().int().min(1).max(14),
    consent: z.boolean().refine((v) => v, "consent"),
  })
  .superRefine((v, ctx) => {
    if (v.day > daysIn(v.month))
      ctx.addIssue({ code: "custom", path: ["day"], message: "day" });
  });
export type OccasionInput = z.input<typeof occasionSchema>;
export type OccasionValues = z.output<typeof occasionSchema>;

export const EMPTY_OCCASION: OccasionInput = {
  label: "",
  month: 1,
  day: 1,
  daysBefore: 5,
  consent: false,
};

const MONTHS = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "UTC",
});
/** "January" … "December". */
export const monthName = (month: number) =>
  MONTHS.format(new Date(Date.UTC(2028, month - 1, 1)));
