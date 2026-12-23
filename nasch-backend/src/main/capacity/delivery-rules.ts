import { addDays, dhakaDate, dhakaHour } from 'src/common/dhaka-time';

export interface DateRules {
  /** Largest lead time among the made-to-order lines, hours. */
  leadTimeHours: number;
  /** Orders after this Dhaka hour count as placed the next morning. */
  cutoffHour: number;
  /** How far ahead a customer may choose. */
  maxDaysAhead: number;
  blackout: ReadonlySet<string>;
}

/**
 * The earliest Dhaka date a made-to-order basket can be delivered: the lead
 * time counted from now (or from the next morning, after the cut-off), rounded
 * up to a whole day, then past any blackout day.
 */
export function earliestDate(now: Date, r: DateRules): string {
  const today = dhakaDate(now);
  const afterCutoff = dhakaHour(now) >= r.cutoffHour;
  const start = afterCutoff ? addDays(today, 1) : today;
  // Lead time in whole days, at least one day for anything made to order.
  const days = Math.max(1, Math.ceil(r.leadTimeHours / 24));
  let d = addDays(start, days);
  for (let i = 0; i < 60 && r.blackout.has(d); i++) d = addDays(d, 1);
  return d;
}

/** The dates a customer may pick, earliest first (blackouts left out). */
export function selectableDates(now: Date, r: DateRules): string[] {
  const first = earliestDate(now, r);
  const last = addDays(dhakaDate(now), r.maxDaysAhead);
  const out: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1))
    if (!r.blackout.has(d)) out.push(d);
  return out;
}

export type DateRefusal = 'TOO_SOON' | 'TOO_FAR' | 'BLACKOUT';

export function checkDate(
  date: string,
  now: Date,
  r: DateRules,
): DateRefusal | null {
  if (r.blackout.has(date)) return 'BLACKOUT';
  if (date < earliestDate(now, r)) return 'TOO_SOON';
  if (date > addDays(dhakaDate(now), r.maxDaysAhead)) return 'TOO_FAR';
  return null;
}

export const DATE_REFUSAL_MESSAGE: Record<DateRefusal, string> = {
  TOO_SOON: 'That delivery date is too soon for these items',
  TOO_FAR: 'That delivery date is too far ahead',
  BLACKOUT: 'We are closed on that day',
};
