import { bannerState, type BannerState } from 'src/main/content/content-rules';

/**
 * The welcome pop-up (D-75). Industry practice, kept here so the console and
 * the API agree: one pop-up at a time, scheduled, shown after a delay, a
 * scroll or exit intent, and never more often than its frequency allows. The
 * storefront never shows it on checkout, sign-in or the console.
 */

/** Visible characters in a pop-up's body: a short message, not an article. */
export const POPUP_BODY_MAX_CHARS = 2000;

export type PopupState = BannerState;
export const popupState = bannerState;

export const TRIGGER_BOUNDS = {
  DELAY: { min: 0, max: 120, unit: 'seconds' },
  SCROLL: { min: 5, max: 100, unit: 'per cent' },
  EXIT: { min: 0, max: 0, unit: '' },
} as const;
export type PopupTriggerName = keyof typeof TRIGGER_BOUNDS;

/** Why a trigger value does not fit its trigger; null when it does. */
export function triggerProblem(
  trigger: PopupTriggerName,
  value: number,
): string | null {
  const b = TRIGGER_BOUNDS[trigger];
  if (trigger === 'EXIT') return null;
  if (!Number.isInteger(value) || value < b.min || value > b.max)
    return trigger === 'DELAY'
      ? `Show it after ${b.min}–${b.max} seconds`
      : `Show it after ${b.min}–${b.max} per cent of the page`;
  return null;
}

/** A coupon code as shown: upper case, letters, digits and hyphens; null when invalid. */
export function cleanCouponCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{1,38}[A-Z0-9]$/.test(code) ? code : null;
}

/** The pop-up visitors see now: live, lowest priority first, then the newest edit. */
export function pickLive<
  T extends {
    isActive: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
    priority: number;
    updatedAt: Date;
  },
>(rows: T[], now: Date): T | null {
  const live = rows.filter((r) => popupState(r, now) === 'LIVE');
  live.sort(
    (a, b) =>
      a.priority - b.priority || b.updatedAt.getTime() - a.updatedAt.getTime(),
  );
  return live[0] ?? null;
}
