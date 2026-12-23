import { dhakaDate } from 'src/common/dhaka-time';

/** Raw events are kept this many calendar months (SECURITY.md). */
export const RAW_MONTHS = 13;

/**
 * The first Dhaka day whose raw events are still kept: the same calendar day
 * 13 months before today (clamped to the month's end, so 31 March counts back
 * to 28 or 29 February). Everything before it is folded into daily totals.
 */
export function rawKeptFrom(now: Date, months = RAW_MONTHS): string {
  const [y, m, d] = dhakaDate(now).split('-').map(Number);
  const total = y * 12 + (m - 1) - months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
