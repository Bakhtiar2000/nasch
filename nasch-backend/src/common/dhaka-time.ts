/**
 * Reporting and delivery days are Dhaka days (UTC+6, no daylight saving).
 * Stored timestamps stay UTC; a calendar date is a `YYYY-MM-DD` string here
 * and a `@db.Date` in the database.
 */
const OFFSET_MS = 6 * 3_600_000;

/** The Dhaka calendar date of an instant, `YYYY-MM-DD`. */
export const dhakaDate = (at: Date): string =>
  new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);

/** The Dhaka hour (0–23) of an instant. */
export const dhakaHour = (at: Date): number =>
  new Date(at.getTime() + OFFSET_MS).getUTCHours();

/** `YYYY-MM-DD` plus whole days. */
export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** A `YYYY-MM-DD` for a `@db.Date` column (midnight UTC, which Postgres stores as that date). */
export const asDbDate = (date: string): Date => new Date(`${date}T00:00:00Z`);

export const isIsoDate = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/** The UTC instant a Dhaka calendar day starts. */
export const dhakaDayStart = (date: string): Date =>
  new Date(`${date}T00:00:00+06:00`);

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** An instant as staff read it in a message: "12 Jan 2027, 14:30" (Dhaka). */
export const dhakaDateTimeText = (at: Date): string => {
  const d = new Date(at.getTime() + OFFSET_MS);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm}`;
};
