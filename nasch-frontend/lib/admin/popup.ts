import { z } from "zod";
import { charCount, type RichDoc } from "@/lib/rich-text";
import type { PopupFrequency, PopupPages, PopupTrigger } from "@/lib/popup";
import { fromDhakaInput, toDhakaInput } from "./campaigns";
import { hrefOk } from "./content";

/**
 * The welcome pop-up form (D-75). The same rules as the API's PopupService,
 * so staff see a problem next to its field; the API checks again.
 */

/** Same as the API (popup-rules.ts). */
export const POPUP_BODY_MAX_CHARS = 2000;

export const TRIGGER_BOUNDS: Record<
  PopupTrigger,
  { min: number; max: number }
> = {
  DELAY: { min: 0, max: 120 },
  SCROLL: { min: 5, max: 100 },
  EXIT: { min: 0, max: 0 },
};

export const PAGES_LABEL: Record<PopupPages, string> = {
  HOME: "The home page only",
  ALL: "Every shop page (never checkout, sign-in or order pages)",
};
export const TRIGGER_LABEL: Record<PopupTrigger, string> = {
  DELAY: "After a few seconds",
  SCROLL: "After scrolling part of the page",
  EXIT: "When the visitor is about to leave",
};
export const FREQUENCY_LABEL: Record<PopupFrequency, string> = {
  ONCE: "Once per visitor",
  SESSION: "Once per visit",
  DAILY: "At most once a day",
};

export const popupSchema = z
  .object({
    name: z.string().trim().min(1, "Name it, for the list here").max(80),
    title: z.string().trim().min(1, "Give it a heading").max(120),
    imageUrl: z.string(),
    imageAlt: z.string().trim().max(200),
    ctaLabel: z.string().trim().max(40),
    ctaHref: z
      .string()
      .trim()
      .max(500)
      .refine(
        (h) => h === "" || hrefOk(h),
        "Use a path like /shop or an https:// address",
      ),
    couponCode: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        (c) => c === "" || /^[A-Z0-9][A-Z0-9-]{1,38}[A-Z0-9]$/.test(c),
        "3–40 letters, digits or hyphens",
      ),
    pages: z.enum(["HOME", "ALL"]),
    trigger: z.enum(["DELAY", "SCROLL", "EXIT"]),
    triggerValue: z.coerce.number().int("A whole number"),
    frequency: z.enum(["ONCE", "SESSION", "DAILY"]),
    isActive: z.boolean(),
    startsAt: z.string(),
    endsAt: z.string(),
    priority: z.coerce.number().int().min(0).max(1000),
  })
  .superRefine((v, ctx) => {
    const b = TRIGGER_BOUNDS[v.trigger];
    if (
      v.trigger !== "EXIT" &&
      (v.triggerValue < b.min || v.triggerValue > b.max)
    )
      ctx.addIssue({
        code: "custom",
        path: ["triggerValue"],
        message:
          v.trigger === "DELAY"
            ? `Between ${b.min} and ${b.max} seconds`
            : `Between ${b.min} and ${b.max} per cent`,
      });
    if (v.ctaLabel && !v.ctaHref)
      ctx.addIssue({
        code: "custom",
        path: ["ctaHref"],
        message: "A button needs an address",
      });
    if (v.imageUrl && !v.imageAlt)
      ctx.addIssue({
        code: "custom",
        path: ["imageAlt"],
        message: "Describe the picture for people who cannot see it",
      });
    const s = fromDhakaInput(v.startsAt);
    const e = fromDhakaInput(v.endsAt);
    if (s && e && e <= s)
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "The end must be after the start",
      });
  });
export type PopupValues = z.input<typeof popupSchema>;

/** A pop-up as the console lists it. */
export interface AdminPopup {
  id: string;
  name: string;
  title: string;
  body: RichDoc;
  imageUrl: string | null;
  imageAlt: string | null;
  ctaLabel: string | null;
  ctaHref: string | null;
  couponCode: string | null;
  pages: PopupPages;
  trigger: PopupTrigger;
  triggerValue: number;
  frequency: PopupFrequency;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  priority: number;
  state: "OFF" | "SCHEDULED" | "LIVE" | "ENDED";
  updatedAt: string;
}

export function popupValues(p: AdminPopup | null): PopupValues {
  return {
    name: p?.name ?? "",
    title: p?.title ?? "",
    imageUrl: p?.imageUrl ?? "",
    imageAlt: p?.imageAlt ?? "",
    ctaLabel: p?.ctaLabel ?? "",
    ctaHref: p?.ctaHref ?? "",
    couponCode: p?.couponCode ?? "",
    pages: p?.pages ?? "HOME",
    trigger: p?.trigger ?? "DELAY",
    triggerValue: p?.triggerValue ?? 5,
    frequency: p?.frequency ?? "ONCE",
    isActive: p?.isActive ?? false,
    startsAt: toDhakaInput(p?.startsAt),
    endsAt: toDhakaInput(p?.endsAt),
    priority: p?.priority ?? 0,
  };
}

/** Why the body cannot be saved, or null. */
export function popupBodyProblem(body: RichDoc): string | null {
  return charCount(body) > POPUP_BODY_MAX_CHARS
    ? `Keep the message under ${POPUP_BODY_MAX_CHARS} characters`
    : null;
}

/** The request body for a save: the whole pop-up. */
export function toPopupBody(v: z.output<typeof popupSchema>, body: RichDoc) {
  return {
    ...v,
    body,
    imageAlt: v.imageUrl ? v.imageAlt : "",
    triggerValue: v.trigger === "EXIT" ? 0 : v.triggerValue,
    startsAt: fromDhakaInput(v.startsAt),
    endsAt: fromDhakaInput(v.endsAt),
  };
}
