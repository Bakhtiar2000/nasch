/**
 * What Coco remembers about this browser (D-117): visits, whether a basket
 * was left, what he last said and when, and whether he was asked to hush.
 * It lives only in this browser (like recently viewed products) and is never
 * sent anywhere; signing out forgets it, so the next person at a shared
 * computer is not greeted as the last one. Pure rules; `store.ts` reads and
 * writes it.
 */

export const COCO_KEY = "nasch.coco";
/** A visit ends after 30 idle minutes (the same rule analytics uses). */
export const VISIT_IDLE_MS = 30 * 60_000;
const DAY = 24 * 60 * 60 * 1000;
/** Cool-down stamps older than this are dropped, and at most this many kept. */
const KEEP_MS = 400 * DAY;
const KEEP_KEYS = 60;

export interface Memory {
  /** Visits so far, this one included. */
  visits: number;
  /** When this visit started, and the last page view. */
  visitAt: number;
  lastSeen: number;
  /** The last page view of the visit before this one. */
  prevSeen: number | null;
  /** The basket had items at the last page view… */
  basket: boolean;
  /** …and at the end of the visit before this one. */
  leftBasket: boolean;
  /** The visit he last spoke in (0: never) and when. */
  saidVisit: number;
  saidAt: number;
  /** When each cool-down key was last used. */
  said: Record<string, number>;
  /** The last line said, so the next is never the same. */
  lastLine: string | null;
  /** Each stage's next line, in turn. */
  turn: Record<string, number>;
  /** Lines with a button, in a row, that were left unused. */
  ignored: number;
  /** "Shh, Coco": quiet until then. */
  hushUntil: number;
}

export function freshMemory(now: number): Memory {
  return {
    visits: 1,
    visitAt: now,
    lastSeen: now,
    prevSeen: null,
    basket: false,
    leftBasket: false,
    saidVisit: 0,
    saidAt: 0,
    said: {},
    lastLine: null,
    turn: {},
    ignored: 0,
    hushUntil: 0,
  };
}

const num = (v: unknown, min = 0) =>
  typeof v === "number" && Number.isFinite(v) && v >= min;
const numbers = (v: unknown): v is Record<string, number> =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.values(v).every((x) => num(x));

/** What was stored, or null when it is missing or not ours. */
export function readMemory(raw: string | null): Memory | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as Partial<Memory>;
    if (
      !num(m.visits, 1) ||
      !num(m.visitAt) ||
      !num(m.lastSeen) ||
      !(m.prevSeen === null || num(m.prevSeen)) ||
      typeof m.basket !== "boolean" ||
      typeof m.leftBasket !== "boolean" ||
      !num(m.saidVisit) ||
      !num(m.saidAt) ||
      !numbers(m.said) ||
      !(m.lastLine === null || typeof m.lastLine === "string") ||
      !numbers(m.turn) ||
      !num(m.ignored) ||
      !num(m.hushUntil)
    )
      return null;
    return m as Memory;
  } catch {
    return null;
  }
}

/**
 * A page view. After 30 idle minutes it is a new visit: the last one's final
 * page view and basket are kept for the greeting. Calling it twice on one
 * page view changes nothing but the time.
 */
export function noteVisit(m: Memory | null, now: number): Memory {
  if (!m) return freshMemory(now);
  if (now - m.lastSeen <= VISIT_IDLE_MS) return { ...m, lastSeen: now };
  return {
    ...m,
    visits: m.visits + 1,
    visitAt: now,
    prevSeen: m.lastSeen,
    leftBasket: m.basket,
    lastSeen: now,
  };
}

export function noteBasket(m: Memory, hasItems: boolean): Memory {
  return m.basket === hasItems ? m : { ...m, basket: hasItems };
}

/** He said `line` (cool-down `key`, `stage`'s turn `next`). */
export function noteSaid(
  m: Memory,
  now: number,
  said: { key: string; stage: string; line: string; next: number },
): Memory {
  const stamps = Object.entries({ ...m.said, [said.key]: now })
    .filter(([, at]) => now - at < KEEP_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, KEEP_KEYS);
  return {
    ...m,
    saidVisit: m.visits,
    saidAt: now,
    said: Object.fromEntries(stamps),
    lastLine: said.line,
    turn: { ...m.turn, [said.stage]: said.next },
  };
}

export type Outcome = "clicked" | "hushed" | "closed" | "timeout";
export const HUSH_MS = 30 * DAY;

/**
 * How the line ended. Using its button, or hushing him, resets the count of
 * ignored lines; closing or letting a line with a button fade adds one.
 */
export function noteOutcome(
  m: Memory,
  now: number,
  outcome: Outcome,
  hadButton: boolean,
): Memory {
  if (outcome === "clicked") return { ...m, ignored: 0 };
  if (outcome === "hushed")
    return { ...m, ignored: 0, hushUntil: now + HUSH_MS };
  return hadButton ? { ...m, ignored: m.ignored + 1 } : m;
}
