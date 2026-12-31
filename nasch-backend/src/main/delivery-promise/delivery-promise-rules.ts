import { addDays, dhakaDate, dhakaDayStart } from 'src/common/dhaka-time';

/** Today's cut-off instant, if it is still ahead (D-101). */
export function cutoffAhead(now: Date, cutoffHour: number): Date | null {
  const at = new Date(
    dhakaDayStart(dhakaDate(now)).getTime() + cutoffHour * 3_600_000,
  );
  return now < at ? at : null;
}

/**
 * The Dhaka day an in-stock order placed `now` leaves the shop: today before
 * the cut-off, otherwise the next morning, then past any closed day.
 */
export function dispatchDay(
  now: Date,
  cutoffHour: number,
  closed: ReadonlySet<string>,
): string {
  let d = cutoffAhead(now, cutoffHour)
    ? dhakaDate(now)
    : addDays(dhakaDate(now), 1);
  for (let i = 0; i < 60 && closed.has(d); i++) d = addDays(d, 1);
  return d;
}

/** The day it should arrive, `days` after dispatch; 0 means the owner set no estimate. */
export const arrivalDay = (dispatch: string, days: number) =>
  days > 0 ? addDays(dispatch, days) : null;

export type DeliveryPromise =
  | {
      kind: 'MADE_TO_ORDER';
      /** The first day with room that can be chosen at checkout; null if none in the window. */
      earliest: string | null;
      /** Order before this instant for `earliest`; null when the time of day does not matter. */
      orderBy: string | null;
    }
  | {
      kind: 'IN_STOCK';
      dispatch: string;
      insideDhaka: string | null;
      outsideDhaka: string | null;
      orderBy: string | null;
    }
  | { kind: 'UNAVAILABLE' };
