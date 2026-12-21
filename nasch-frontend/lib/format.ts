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
