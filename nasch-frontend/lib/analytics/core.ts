/**
 * First-party analytics, browser half (M-42). Pure rules here; side effects
 * in `client.ts`. The server normalises touches and hashes ids; this side only
 * collects what the URL and referrer say and keeps ids random. A signed-in
 * customer's browser is linked to their account by the server (D-114).
 */

export const BROWSER_EVENTS = [
  "page_view",
  "view_item_list",
  "view_item",
  "search",
  "select_item",
  "add_to_wishlist",
  "add_to_cart",
  "remove_from_cart",
  "view_cart",
  "begin_checkout",
  "add_shipping_info",
  "add_payment_info",
  // D-114: attention on a page.
  "scroll",
  "user_engagement",
  // D-117: Coco's greeting; `listName` says which one. Never sent to vendors.
  "coco_shown",
  "coco_clicked",
  "coco_hushed",
] as const;
export type BrowserEvent = (typeof BROWSER_EVENTS)[number];

export interface EventProps {
  path?: string;
  productId?: string;
  quantity?: number;
  searchTerm?: string;
  listName?: string;
  scrollPercent?: number;
  engagedSeconds?: number;
}

export interface RawTouch {
  source?: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  referrer?: string;
  landingPath?: string;
  at?: string;
}

export interface State {
  visitorId: string;
  sessionId: string;
  lastSeen: number;
  first?: RawTouch;
  last?: RawTouch;
}

export const SESSION_IDLE_MS = 30 * 60_000;
const UTM = ["source", "medium", "campaign", "content", "term"] as const;

/**
 * What brought this page view, if it says anything: UTM parameters, or a
 * referrer from another site. Our own pages and no referrer say nothing.
 */
export function touchFrom(
  search: string,
  referrer: string,
  path: string,
  ownHost: string,
  now: Date,
): RawTouch | null {
  const q = new URLSearchParams(search);
  const touch: RawTouch = {};
  for (const k of UTM) {
    const v = q.get(`utm_${k}`)?.trim();
    if (v) touch[k] = v.slice(0, 200);
  }
  let external = false;
  if (referrer) {
    try {
      external =
        new URL(referrer).hostname.replace(/^www\./, "") !==
        ownHost.replace(/^www\./, "");
    } catch {
      external = false;
    }
  }
  if (!touch.source && !external) return null;
  if (external) touch.referrer = referrer.slice(0, 2000);
  touch.landingPath = path;
  touch.at = now.toISOString();
  return touch;
}

/**
 * The next state for a page view. A session ends after 30 idle minutes. The
 * first touch is kept for good; the last touch changes only when something
 * says where the visitor came from (direct never overwrites a campaign).
 */
export function advance(
  prev: State | null,
  touch: RawTouch | null,
  now: number,
  newId: () => string,
): State {
  const fresh = !prev || now - prev.lastSeen > SESSION_IDLE_MS;
  return {
    visitorId: prev?.visitorId ?? newId(),
    sessionId: fresh ? newId() : prev.sessionId,
    lastSeen: now,
    first: prev?.first ?? touch ?? undefined,
    last: touch ?? prev?.last,
  };
}

/** Parse what was stored, dropping anything malformed. */
export function readState(raw: string | null): State | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<State>;
    const ok = (v: unknown) =>
      typeof v === "string" && /^[0-9a-f]{32}$/.test(v);
    if (!ok(s.visitorId) || !ok(s.sessionId) || typeof s.lastSeen !== "number")
      return null;
    return s as State;
  } catch {
    return null;
  }
}

/** Global Privacy Control or Do Not Track: then nothing is collected. */
export function optedOut(nav: {
  globalPrivacyControl?: boolean;
  doNotTrack?: string | null;
}): boolean {
  return nav.globalPrivacyControl === true || nav.doNotTrack === "1";
}

/** How far down a page counts, in steps (the server accepts only these). */
export const SCROLL_STEPS = [25, 50, 75, 90] as const;
/** The server's cap on one piece of visible time. */
export const MAX_ENGAGED_SECONDS = 1800;

/**
 * How far down the page the bottom of the screen is, in percent; null when
 * the page does not scroll (it is all on screen, which says nothing).
 */
export function scrollDepth(
  scrollTop: number,
  viewport: number,
  pageHeight: number,
): number | null {
  if (pageHeight <= viewport + 1) return null;
  return Math.min(100, ((scrollTop + viewport) / pageHeight) * 100);
}

/** Steps reached at this depth and not reported yet, smallest first. */
export function stepsReached(
  depth: number | null,
  reported: ReadonlySet<number>,
): number[] {
  if (depth === null) return [];
  return SCROLL_STEPS.filter((s) => depth >= s && !reported.has(s));
}

/** Visible time worth a piece: whole seconds, at least one, capped. */
export function engagedSeconds(ms: number): number | null {
  const s = Math.round(ms / 1000);
  return s >= 1 ? Math.min(s, MAX_ENGAGED_SECONDS) : null;
}
