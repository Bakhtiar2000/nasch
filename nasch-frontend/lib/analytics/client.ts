/**
 * Browser runtime for first-party analytics. Events queue in memory and go
 * out in batches (≤ 20) with `sendBeacon`, so a page closing does not lose
 * them and never waits for them. Nothing is sent with Global Privacy Control
 * or Do Not Track on. Only random ids are kept; the server hashes them.
 *
 * D-114: each page also reports how far down it was scrolled and how long it
 * was on screen (batched with the rest, never a request of its own), and a
 * signed-in customer's browser tells the server whose it is, once per sign-in.
 * Signing out gives the browser a new visitor id.
 */
import {
  advance,
  engagedSeconds,
  optedOut,
  readState,
  scrollDepth,
  stepsReached,
  touchFrom,
  type BrowserEvent,
  type EventProps,
  type State,
} from "./core";
import { forwardEvent, forwardPageView } from "./vendors";

const KEY = "nasch_analytics";
/** `<account id>:<visitor id>` once the server has linked them. */
const LINKED = "nasch_analytics_linked";
const ENDPOINT = "/backend/events";
const BATCH = 20;
const DELAY_MS = 3000;

let queue: ({ name: BrowserEvent } & EventProps)[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let landed = false;
let listening = false;

/** The page being read: its address, time on screen, steps scrolled past. */
interface Reading {
  path: string;
  visibleSince: number | null;
  engagedMs: number;
  scrolled: Set<number>;
}
let reading: Reading | null = null;
/**
 * The product a page shows, keyed by address: the product page's view_item
 * can be recorded before or after its page view (effects run child first),
 * and attention events carry the product only for their own page.
 */
let pageProduct: { path: string; productId: string } | null = null;
let scrollFrame = 0;

const browser = () => typeof window !== "undefined";
const off = () =>
  !browser() ||
  optedOut(navigator as Navigator & { globalPrivacyControl?: boolean });

function newId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

function load(): State | null {
  try {
    return readState(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

function save(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: ids live for this page only */
  }
}

function touchNow() {
  return advance(load(), null, Date.now(), newId);
}

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  const s = load();
  while (queue.length && s) {
    const events = queue.splice(0, BATCH);
    const body = JSON.stringify({
      visitorId: s.visitorId,
      sessionId: s.sessionId,
      touch: s.last,
      events,
    });
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(
        ENDPOINT,
        new Blob([body], { type: "application/json" }),
      );
    if (!sent)
      void fetch(ENDPOINT, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body,
      }).catch(() => undefined);
  }
  queue = [];
}

function readingProps(r: Reading): EventProps {
  const productId =
    pageProduct?.path === r.path ? pageProduct.productId : undefined;
  return { path: r.path, ...(productId ? { productId } : {}) };
}

/** Bank the visible time so far as one piece, if it is worth one. */
function settleReading(now = Date.now()) {
  const r = reading;
  if (!r) return;
  if (r.visibleSince !== null) {
    r.engagedMs += now - r.visibleSince;
    r.visibleSince = document.visibilityState === "visible" ? now : null;
  }
  const seconds = engagedSeconds(r.engagedMs);
  if (seconds === null) return;
  r.engagedMs = 0;
  enqueue("user_engagement", { ...readingProps(r), engagedSeconds: seconds });
}

function onScroll() {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    const r = reading;
    if (!r || off()) return;
    const el = document.documentElement;
    const steps = stepsReached(
      scrollDepth(scrollY, innerHeight, el.scrollHeight),
      r.scrolled,
    );
    for (const step of steps) {
      r.scrolled.add(step);
      enqueue("scroll", { ...readingProps(r), scrollPercent: step });
    }
  });
}

function leaving() {
  settleReading();
  flush();
}

function enqueue(name: BrowserEvent, props: EventProps) {
  queue.push({ name, ...props });
  if (!listening) {
    listening = true;
    addEventListener("pagehide", leaving);
    addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") leaving();
      else if (reading && reading.visibleSince === null)
        reading.visibleSince = Date.now();
    });
  }
  if (queue.length >= BATCH) flush();
  else if (!timer) timer = setTimeout(flush, DELAY_MS);
}

/**
 * A page view. The first one after the page loads also reads the URL's UTM
 * parameters and the referrer; later ones (in-app navigation) do not.
 */
export function pageView(path: string) {
  if (off()) return;
  const touch = landed
    ? null
    : touchFrom(
        location.search,
        document.referrer,
        path,
        location.hostname,
        new Date(),
      );
  landed = true;
  save(advance(load(), touch, Date.now(), newId));
  // The page being left gets its time on screen first.
  if (reading?.path !== path) {
    settleReading();
    reading = {
      path,
      visibleSince: document.visibilityState === "visible" ? Date.now() : null,
      engagedMs: 0,
      scrolled: new Set(),
    };
  }
  enqueue("page_view", { path });
  forwardPageView(path);
}

export function track(name: BrowserEvent, props: EventProps = {}) {
  if (off()) return;
  if (name === "view_item" && props.productId)
    pageProduct = { path: location.pathname, productId: props.productId };
  save(touchNow());
  enqueue(name, props);
  forwardEvent(name, props);
}

/** The browser's visitor id, for "add to basket" (D-114); none when opted out. */
export function visitorIdForBasket(): string | undefined {
  if (off()) return undefined;
  return load()?.visitorId;
}

/**
 * The browser's visitor id, for Coco to ask about the order this browser
 * placed as a guest (D-117); none when opted out.
 */
export function visitorIdForCoco(): string | undefined {
  if (off()) return undefined;
  return load()?.visitorId;
}

/**
 * A signed-in customer's browser tells the server whose it is (D-114), once
 * per account and visitor id. Signed in, so it needs the access token; the
 * server ignores staff accounts.
 */
export function linkVisitor(userId: string, accessToken: string) {
  if (off()) return;
  const s = load() ?? touchNow();
  save(s);
  const mark = `${userId}:${s.visitorId}`;
  try {
    if (localStorage.getItem(LINKED) === mark) return;
  } catch {
    /* private mode: link every page load, which is harmless */
  }
  void fetch(`${ENDPOINT}/identify`, {
    method: "POST",
    keepalive: true,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ visitorId: s.visitorId }),
  })
    .then((r) => {
      if (r.ok) localStorage.setItem(LINKED, mark);
    })
    .catch(() => undefined);
}

/**
 * Signed out: what was queued goes under the old id, then the browser starts
 * over with a new one, so the next person at this computer is not filed
 * under the last one's name. Where they came from goes too: it was theirs.
 */
export function forgetVisitor() {
  if (!browser()) return;
  leaving();
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(LINKED);
  } catch {
    /* nothing stored */
  }
}

/** Sent with the order: the server normalises and stores it (D-23). */
export function attributionForOrder() {
  if (off()) return undefined;
  const s = load();
  if (!s) return undefined;
  return {
    visitorId: s.visitorId,
    sessionId: s.sessionId,
    first: s.first,
    last: s.last,
  };
}
