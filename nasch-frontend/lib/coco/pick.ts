import { t } from "@/lib/messages";
import type { Memory } from "./memory";

/**
 * Which line Coco says to greet a visitor on the home page, if any (D-117).
 * He is a friendly host, never a nag:
 *
 * - at most one line a visit, only on the home page, never over the welcome
 *   pop-up, and nothing for the rest of a month once asked to hush;
 * - small talk (welcomes, the basket, signing in) waits 12 hours after his
 *   last line, a week once three lines with a button went unused in a row;
 * - each kind has its own cool-down: a welcome every three days at most, the
 *   basket once a week, signing in once a month; news about an order, a
 *   delivery, an occasion or a festival is said once;
 * - a first visit gets no small talk (news and a festival greeting aside).
 *
 * The backend decides the facts (`GET /journey/me`, `POST /journey/guest`);
 * this decides the words, first match wins.
 */

export type Stage =
  | "placed"
  | "preparing"
  | "onTheWay"
  | "delivered"
  | "occasion"
  | "festival"
  | "regular"
  | "customer"
  | "firstTreat"
  | "basket"
  | "longAway"
  | "signIn"
  | "buddy"
  | "intro";

/** As the backend sends it (journey-rules.ts). */
export interface JourneyFacts {
  name: string | null;
  orders: number;
  active: { number: string; stage: "placed" | "preparing" | "onTheWay" } | null;
  delivered: { number: string; review: string | null } | null;
  occasion: { key: string; label: string; days: number } | null;
}

/** The console's switches for him (settings `coco.*`). */
export interface CocoConfig {
  orderUpdates: boolean;
  occasions: boolean;
  welcomeBack: boolean;
  basket: boolean;
  signInNudge: boolean;
  greeting: { text: string; from: string; to: string } | null;
}

export const COCO_DEFAULTS: CocoConfig = {
  orderUpdates: true,
  occasions: true,
  welcomeBack: true,
  basket: true,
  signInNudge: true,
  greeting: null,
};

export interface PickInput {
  now: number;
  memory: Memory;
  /** Null when unknown (no answer, opted out of analytics, no account). */
  facts: JourneyFacts | null;
  signedIn: boolean;
  basketItems: number;
  config: CocoConfig;
  /** The welcome pop-up showed during this visit. */
  popupThisVisit: boolean;
  /** Today in Dhaka, YYYY-MM-DD (the festival greeting's dates are Dhaka days). */
  today: string;
  /** The visitor's own hour, 0–23, for "Morning, buddy!". */
  hour: number;
}

export interface Pick {
  stage: Stage;
  /** Cool-down key: once said, it waits (or never comes back). */
  key: string;
  text: string;
  action: { label: string; href: string } | null;
  /** The stage's next turn, for the memory. */
  next: number;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
export const SMALL_TALK_GAP = 12 * HOUR;
export const BACK_OFF_GAP = 7 * DAY;
export const BACK_OFF_AFTER = 3;
export const WELCOME_EVERY = 3 * DAY;
export const BASKET_EVERY = 7 * DAY;
export const SIGN_IN_EVERY = 30 * DAY;
export const LONG_AWAY = 30 * DAY;
export const REGULAR_ORDERS = 3;
const ONCE = Infinity;

/** Today in Dhaka (UTC+6, no daylight saving), YYYY-MM-DD. */
export const dhakaToday = (now: number) =>
  new Date(now + 6 * HOUR).toISOString().slice(0, 10);

type Part = "morning" | "afternoon" | "evening";
const partOf = (hour: number): Part =>
  hour >= 5 && hour < 12
    ? "morning"
    : hour < 17 && hour >= 12
      ? "afternoon"
      : "evening";

/** A short, stable tag for a festival greeting: new text or dates say it again. */
export function greetingTag(g: { text: string; from: string }): string {
  let h = 5381;
  for (const c of `${g.text}|${g.from}`) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

export const greetingLive = (g: CocoConfig["greeting"], today: string) =>
  !!g &&
  !!g.text.trim() &&
  !!g.from &&
  !!g.to &&
  g.from <= today &&
  today <= g.to;

interface Candidate {
  stage: Stage;
  key: string;
  every: number;
  lines: string[];
  action?: { label: string; href: string } | null;
  /** News: not held back by the small-talk gap. */
  news?: boolean;
}

function candidates(i: PickInput): Candidate[] {
  const { facts, memory: m, config: c, signedIn } = i;
  const L = t.coco;
  const name = signedIn ? (facts?.name ?? null) : null;
  const out: Candidate[] = [];
  const order = facts?.active;
  if (c.orderUpdates && order)
    out.push({
      stage: order.stage,
      key: `order:${order.number}:${order.stage}`,
      every: ONCE,
      lines: L[order.stage](name),
      action: {
        label: L.actions.track,
        href: `/order/${encodeURIComponent(order.number)}`,
      },
      news: true,
    });
  const got = facts?.delivered;
  if (c.orderUpdates && got)
    out.push({
      stage: "delivered",
      key: `delivered:${got.number}`,
      every: ONCE,
      lines: L.delivered(!!got.review),
      action: got.review
        ? {
            label: L.actions.review,
            href: `/product/${encodeURIComponent(got.review)}#reviews`,
          }
        : null,
      news: true,
    });
  const day = facts?.occasion;
  if (c.occasions && signedIn && day)
    out.push({
      stage: "occasion",
      key: `occasion:${day.key}`,
      every: ONCE,
      lines: [L.occasion(day.label, day.days)],
      action: { label: L.actions.gift, href: "/shop" },
      news: true,
    });
  const g = c.greeting;
  if (g && greetingLive(g, i.today))
    out.push({
      stage: "festival",
      key: `festival:${greetingTag(g)}`,
      every: ONCE,
      lines: [g.text.trim()],
      news: true,
    });
  if (c.welcomeBack && m.visits > 1) {
    const orders = facts?.orders ?? 0;
    if (name && orders >= REGULAR_ORDERS)
      out.push({
        stage: "regular",
        key: "welcome",
        every: WELCOME_EVERY,
        lines: L.regular(name),
      });
    else if (orders >= 1)
      out.push({
        stage: "customer",
        key: "welcome",
        every: WELCOME_EVERY,
        lines: L.customer(name),
      });
    else if (name)
      out.push({
        stage: "firstTreat",
        key: "welcome",
        every: WELCOME_EVERY,
        lines: L.firstTreat(name),
      });
  }
  if (c.basket && m.visits > 1 && m.leftBasket && i.basketItems > 0)
    out.push({
      stage: "basket",
      key: "basket",
      every: BASKET_EVERY,
      lines: L.basket,
      action: { label: L.actions.basket, href: "/cart" },
    });
  if (c.welcomeBack && m.prevSeen !== null && i.now - m.prevSeen >= LONG_AWAY)
    out.push({
      stage: "longAway",
      key: "welcome",
      every: WELCOME_EVERY,
      lines: L.longAway,
    });
  if (c.signInNudge && !signedIn && m.visits >= 4)
    out.push({
      stage: "signIn",
      key: "signIn",
      every: SIGN_IN_EVERY,
      lines: L.signIn,
      action: { label: L.actions.signIn, href: "/login" },
    });
  if (c.welcomeBack && m.visits >= 3)
    out.push({
      stage: "buddy",
      key: "welcome",
      every: WELCOME_EVERY,
      lines: L.buddy(partOf(i.hour)),
    });
  if (c.welcomeBack && m.visits === 2)
    out.push({ stage: "intro", key: "intro", every: ONCE, lines: L.intro });
  return out;
}

export function pickLine(i: PickInput): Pick | null {
  const m = i.memory;
  if (i.now < m.hushUntil || m.saidVisit === m.visits || i.popupThisVisit)
    return null;
  const gap = m.ignored >= BACK_OFF_AFTER ? BACK_OFF_GAP : SMALL_TALK_GAP;
  const quietEnough = i.now - m.saidAt >= gap;
  for (const c of candidates(i)) {
    if (!c.news && !quietEnough) continue;
    const last = m.said[c.key];
    if (last !== undefined && (c.every === ONCE || i.now - last < c.every))
      continue;
    // In turn, and never the line he said last.
    let at = (m.turn[c.stage] ?? 0) % c.lines.length;
    if (c.lines.length > 1 && c.lines[at] === m.lastLine)
      at = (at + 1) % c.lines.length;
    return {
      stage: c.stage,
      key: c.key,
      text: c.lines[at],
      action: c.action ?? null,
      next: at + 1,
    };
  }
  return null;
}
