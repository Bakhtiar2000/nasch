import type { RichDoc } from "@/lib/rich-text";

/**
 * The welcome pop-up (D-75) as the storefront gets it (`GET /content/popup`),
 * and the rules for when a visitor sees it. The API decides which pop-up is
 * live; the browser decides whether *this visitor* sees it now, from what it
 * remembers locally (nothing is sent anywhere).
 */

export type PopupPages = "HOME" | "ALL";
export type PopupTrigger = "DELAY" | "SCROLL" | "EXIT";
export type PopupFrequency = "ONCE" | "SESSION" | "DAILY";

export interface PublicPopup {
  id: string;
  /** Changes whenever staff save it, so an edited pop-up shows again. */
  version: string;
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
}

/** Never in the way of paying, signing in, an order's confirmation or the console. */
const QUIET = [
  "/checkout",
  "/login",
  "/register",
  "/forgot-password",
  "/order",
  "/admin",
  "/newsletter",
];

export function popupAllowedOn(pages: PopupPages, pathname: string): boolean {
  if (QUIET.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
    return false;
  return pages === "ALL" || pathname === "/";
}

export const POPUP_SEEN_KEY = "nasch.popup";

/** What the browser remembers: which version was seen, and when. */
export interface PopupSeen {
  id: string;
  version: string;
  at: number;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Whether to show it, given when this visitor last saw it (`seen`, from local
 * storage) and whether they saw it in this tab session (`seenThisSession`).
 * A new version (staff saved it again) counts as unseen.
 */
export function popupDue(
  p: Pick<PublicPopup, "id" | "version" | "frequency">,
  seen: PopupSeen | null,
  seenThisSession: boolean,
  now: number,
): boolean {
  const same = seen && seen.id === p.id && seen.version === p.version;
  switch (p.frequency) {
    case "ONCE":
      return !same;
    case "SESSION":
      return !(same && seenThisSession);
    case "DAILY":
      return !same || now - seen.at >= DAY;
  }
}

/** A stored record, read defensively (it may be missing or edited by hand). */
export function readSeen(raw: string | null): PopupSeen | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PopupSeen>;
    return typeof v.id === "string" &&
      typeof v.version === "string" &&
      typeof v.at === "number" &&
      Number.isFinite(v.at)
      ? { id: v.id, version: v.version, at: v.at }
      : null;
  } catch {
    return null;
  }
}
