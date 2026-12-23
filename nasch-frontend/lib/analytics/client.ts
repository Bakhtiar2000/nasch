/**
 * Browser runtime for first-party analytics. Events queue in memory and go
 * out in batches (≤ 20) with `sendBeacon`, so a page closing does not lose
 * them and never waits for them. Nothing is sent with Global Privacy Control
 * or Do Not Track on. Only random ids are kept; the server hashes them.
 */
import {
  advance,
  optedOut,
  readState,
  touchFrom,
  type BrowserEvent,
  type EventProps,
  type State,
} from "./core";
import { forwardEvent, forwardPageView } from "./vendors";

const KEY = "nasch_analytics";
const ENDPOINT = "/backend/events";
const BATCH = 20;
const DELAY_MS = 3000;

let queue: ({ name: BrowserEvent } & EventProps)[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let landed = false;
let listening = false;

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

function enqueue(name: BrowserEvent, props: EventProps) {
  queue.push({ name, ...props });
  if (!listening) {
    listening = true;
    addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }
  if (queue.length >= BATCH) flush();
  else if (!timer) timer = setTimeout(flush, DELAY_MS);
}

/**
 * A page view. The first one after the page loads also reads the URL's UTM
 * parameters and the referrer; later ones (in-app navigation) do not.
 */
export function pageView(path: string, locale: "bn" | "en") {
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
  enqueue("page_view", { path, locale });
  forwardPageView(path);
}

export function track(name: BrowserEvent, props: EventProps = {}) {
  if (off()) return;
  save(touchNow());
  enqueue(name, props);
  forwardEvent(name, props);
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
