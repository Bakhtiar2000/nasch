/** Money arrives as a decimal string ("450.00"); it is only ever formatted here.  */
export function formatMoney(
  amount: string | number | null | undefined,
): string {
  if (amount === null || amount === undefined || amount === "") return "";
  const n = Number(amount);
  if (!Number.isFinite(n)) return "";
  const whole = Number.isInteger(n);
  return (
    "৳" +
    new Intl.NumberFormat("en-BD", {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(n)
  );
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-BD").format(n);
}

const MONTHS = [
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
];

/**
 * "24 Dec, 10:00" in Dhaka time (UTC+6, no DST). Built by hand rather than
 * with Intl so the server and the browser print exactly the same text.
 */
export function formatDhakaDateTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const d = new Date(t + 6 * 3_600_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${hh}:${mm}`;
}

/** "24 Dec 2026" on the Dhaka calendar, the same on server and browser. */
export function formatDhakaDate(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const d = new Date(t + 6 * 3_600_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "20% off" / "৳150 off". */
export function discountLabel(
  type: "PERCENT" | "FIXED",
  value: string | number,
): string {
  const n = Number(value);
  const amount = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return type === "PERCENT" ? `${amount}% off` : `৳${amount} off`;
}
