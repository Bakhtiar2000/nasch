import { t } from "@/lib/messages";

/** What `GET /products/:slug/delivery` returns (D-101). */
export type DeliveryPromise =
  | { kind: "MADE_TO_ORDER"; earliest: string | null; orderBy: string | null }
  | {
      kind: "IN_STOCK";
      dispatch: string;
      insideDhaka: string | null;
      outsideDhaka: string | null;
      orderBy: string | null;
    }
  | { kind: "UNAVAILABLE" };

const DAY_MS = 86_400_000;
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Today's Dhaka date, YYYY-MM-DD. */
export const dhakaToday = (nowMs: number) =>
  new Date(nowMs + 6 * 3_600_000).toISOString().slice(0, 10);

/** "today", "tomorrow" or "Friday 12 March", for a Dhaka YYYY-MM-DD. Same text on server and browser. */
export function dayWord(date: string, nowMs: number): string {
  const today = dhakaToday(nowMs);
  const gap = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      DAY_MS,
  );
  if (gap === 0) return t.delivery.today;
  if (gap === 1) return t.delivery.tomorrow;
  const d = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "3 h 20 min", "45 min"; at least one minute. */
export function timeLeft(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export interface PromiseLines {
  main: string;
  /** "Order within 3 h 20 min" while the cut-off is ahead. */
  countdown: string | null;
  detail: string | null;
}

/** The words the product page shows; null when it should say nothing. */
export function promiseLines(
  p: DeliveryPromise,
  nowMs: number,
): PromiseLines | null {
  const d = t.delivery;
  const left = "orderBy" in p && p.orderBy ? Date.parse(p.orderBy) - nowMs : 0;
  const within = (text: string) =>
    left > 0 ? text.replace("{time}", timeLeft(left)) : null;
  const day = (date: string) => dayWord(date, nowMs);

  if (p.kind === "MADE_TO_ORDER") {
    if (!p.earliest) return { main: d.noDates, countdown: null, detail: null };
    return {
      main: d.earliest.replace("{day}", day(p.earliest)),
      countdown: within(d.orderWithin),
      detail: d.madeFresh,
    };
  }
  if (p.kind === "IN_STOCK") {
    const inside = p.insideDhaka
      ? d.insideDhaka.replace("{day}", day(p.insideDhaka))
      : null;
    const detail = p.outsideDhaka
      ? inside
        ? `${inside} · ${d.elsewhere.replace("{day}", day(p.outsideDhaka))}`
        : d.outsideDhaka.replace("{day}", day(p.outsideDhaka))
      : inside;
    return {
      main: d.dispatch.replace("{day}", day(p.dispatch)),
      countdown: within(d.orderWithinDispatch),
      detail,
    };
  }
  return null;
}
