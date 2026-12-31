/**
 * Referral links (M-73, D-105). A friend arrives at `/?ref=REF-XXXXXX`; the
 * code is kept in this browser for a while and put in the checkout's coupon
 * box. The server decides whether it applies (first order, not one's own).
 */
export const REFERRAL_KEY = "nasch.referral";
export const REFERRAL_KEEP_DAYS = 30;
const DAY_MS = 86_400_000;
const CODE = /^REF-[A-HJKMNP-Z2-9]{6}$/;

export function isReferralCode(v: string): boolean {
  return CODE.test(v);
}

/** The referral code in a query string (`?ref=…`), tidied, or null. */
export function referralFromSearch(search: string): string | null {
  const raw = new URLSearchParams(search).get("ref");
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  return isReferralCode(code) ? code : null;
}

/** What is stored for a code seen now. */
export function referralRecord(code: string, now: number): string {
  return JSON.stringify({ code, at: now });
}

/** The stored code, unless it is missing, malformed or too old. */
export function storedReferral(raw: string | null, now: number): string | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { code?: unknown; at?: unknown };
    if (typeof v.code !== "string" || typeof v.at !== "number") return null;
    if (!isReferralCode(v.code)) return null;
    if (now - v.at > REFERRAL_KEEP_DAYS * DAY_MS || v.at > now) return null;
    return v.code;
  } catch {
    return null;
  }
}

/** The query string without `ref`, for replacing the address once it is kept. */
export function withoutReferral(search: string): string {
  const p = new URLSearchParams(search);
  p.delete("ref");
  const rest = p.toString();
  return rest ? `?${rest}` : "";
}

/** After an order: a kept referral code that was used is forgotten (one first order). */
export function forgetUsedReferral(couponCode: string | undefined): void {
  if (!couponCode) return;
  try {
    const kept = storedReferral(localStorage.getItem(REFERRAL_KEY), Date.now());
    if (kept === couponCode.trim().toUpperCase())
      localStorage.removeItem(REFERRAL_KEY);
  } catch {
    // Storage unavailable: nothing was kept.
  }
}
