import type { Locale } from "./i18n";

/** Money arrives as a decimal string ("450.00"); it is only ever formatted here. Digits are display-only (D-13). */
export function formatMoney(
  amount: string | number | null | undefined,
  locale: Locale,
): string {
  if (amount === null || amount === undefined || amount === "") return "";
  const n = Number(amount);
  if (!Number.isFinite(n)) return "";
  const whole = Number.isInteger(n);
  return (
    "৳" +
    new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(n)
  );
}

export function formatNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD").format(n);
}

const MONTHS = {
  en: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],
  bn: [
    "জানু",
    "ফেব্রু",
    "মার্চ",
    "এপ্রিল",
    "মে",
    "জুন",
    "জুলাই",
    "আগস্ট",
    "সেপ্টে",
    "অক্টো",
    "নভে",
    "ডিসে",
  ],
};
const bnDigits = (s: string) =>
  s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

/**
 * "24 Dec, 10:00" in Dhaka time (UTC+6, no DST). Built by hand rather than
 * with Intl so the server and the browser print exactly the same text.
 */
export function formatDhakaDateTime(iso: string, locale: Locale): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const d = new Date(t + 6 * 3_600_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const text = `${d.getUTCDate()} ${MONTHS[locale][d.getUTCMonth()]}, ${hh}:${mm}`;
  return locale === "bn" ? bnDigits(text) : text;
}

/** "24 Dec 2026" on the Dhaka calendar, the same on server and browser. */
export function formatDhakaDate(iso: string, locale: Locale): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const d = new Date(t + 6 * 3_600_000);
  const text = `${d.getUTCDate()} ${MONTHS[locale][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return locale === "bn" ? bnDigits(text) : text;
}

/** "20% off" / "৳150 off" (bn: "২০% ছাড়"). */
export function discountLabel(
  type: "PERCENT" | "FIXED",
  value: string | number,
  locale: Locale = "en",
): string {
  const n = Number(value);
  const amount = Number.isInteger(n) ? String(n) : n.toFixed(2);
  if (locale === "bn")
    return type === "PERCENT"
      ? `${bnDigits(amount)}% ছাড়`
      : `৳${bnDigits(amount)} ছাড়`;
  return type === "PERCENT" ? `${amount}% off` : `৳${amount} off`;
}
