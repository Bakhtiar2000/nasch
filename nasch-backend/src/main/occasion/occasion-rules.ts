import { addDays } from 'src/common/dhaka-time';

/** Occasions one account may keep (D-100). */
export const MAX_OCCASIONS = 10;
export const DEFAULT_DAYS_BEFORE = 5;
export const MIN_DAYS_BEFORE = 1;
export const MAX_DAYS_BEFORE = 14;
export const OCCASION_LABEL_MAX = 60;

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** A day that exists in some year: 29 February is allowed, 31 April is not. */
export const validDay = (month: number, day: number) =>
  Number.isInteger(month) &&
  Number.isInteger(day) &&
  month >= 1 &&
  month <= 12 &&
  day >= 1 &&
  day <= DAYS_IN_MONTH[month - 1];

const pad = (n: number) => String(n).padStart(2, '0');

/** The occasion's date in `year` as YYYY-MM-DD; 29 February falls on the 28th off leap years. */
export function occasionDate(month: number, day: number, year: number) {
  const d = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
  return `${year}-${pad(month)}-${pad(d)}`;
}

export interface ReminderTiming {
  month: number;
  day: number;
  daysBefore: number;
  lastSentYear: number | null;
}

/**
 * The occasion a reminder is due for on `today` (a Dhaka YYYY-MM-DD), or null.
 * Due from `daysBefore` days ahead until the day before: a reminder on the day
 * itself is too late to order for it. Once per occasion year, so a sweep that
 * runs every few hours sends it once, and one missed by an outage still goes
 * out the next day while there is time. An occasion early in January is
 * reminded of in late December, for the coming year.
 */
export function dueOccasion(
  r: ReminderTiming,
  today: string,
): { year: number; date: string; daysLeft: number } | null {
  const thisYear = Number(today.slice(0, 4));
  for (const year of [thisYear, thisYear + 1]) {
    if (r.lastSentYear !== null && r.lastSentYear >= year) continue;
    const date = occasionDate(r.month, r.day, year);
    if (today >= addDays(date, -r.daysBefore) && today < date)
      return { year, date, daysLeft: daysBetween(today, date) };
  }
  return null;
}

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

/** "Friday 2 January" for a YYYY-MM-DD. */
export const spokenDate = (date: string) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .format(new Date(`${date}T00:00:00Z`))
    .replace(',', '');
