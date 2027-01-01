/**
 * Loads GA4 / GTM / the Meta Pixel / Microsoft Clarity after consent and
 * forwards our events to them (M-44, D-114). Their scripts load when the
 * browser is idle, so they do not compete with the page for the first paint
 * or the first tap; calls made before then are queued by each vendor's stub. Rules are in `consent.ts`; this file only does the side
 * effects. Tag ids are build-time configuration (`NEXT_PUBLIC_*`), because the
 * Content-Security-Policy that lets their scripts in is fixed at build too
 * (D-12, `next.config.ts`).
 */
import { optedOut } from "./core";
import type { BrowserEvent, EventProps } from "./core";
import {
  allowedVendors,
  cleanLocation,
  cleanPath,
  cleanReferrer,
  consentMode,
  consentOf,
  gaEvent,
  isPrivate,
  metaEvent,
  purchaseEvents,
  readConsent,
  recordable,
  tagsFrom,
  type Consent,
} from "./consent";
import { siteConfig } from "@/site.config";

export const TAGS = tagsFrom({
  ga4: process.env.NEXT_PUBLIC_GA_ID,
  gtm: process.env.NEXT_PUBLIC_GTM_ID,
  metaPixel: process.env.NEXT_PUBLIC_META_PIXEL_ID,
  clarity: process.env.NEXT_PUBLIC_CLARITY_ID,
});

const KEY = "nasch_consent";

type Fn = (...args: unknown[]) => void;
type Fbq = Fn & {
  callMethod?: Fn;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
  disablePushState?: boolean;
};
type Clarity = Fn & { q?: unknown[] };
type W = Window & {
  dataLayer?: unknown[];
  gtag?: Fn;
  fbq?: Fbq;
  _fbq?: Fbq;
  clarity?: Clarity;
};

const loaded = {
  google: false,
  ga4: false,
  gtm: false,
  metaPixel: false,
  clarity: false,
};
const listeners = new Set<() => void>();

const win = () => window as W;

export function isOptedOut(): boolean {
  return optedOut(navigator as Navigator & { globalPrivacyControl?: boolean });
}

export function readStoredConsent(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function currentConsent(): Consent | null {
  return readConsent(readStoredConsent(), Date.now());
}

/** For `useSyncExternalStore`: re-render when the choice changes. */
export function subscribeConsent(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** A vendor script, added once the browser has a quiet moment (≤ 3 s). */
function script(src: string) {
  const add = () => {
    const s = document.createElement("script");
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  };
  if (typeof requestIdleCallback === "function")
    requestIdleCallback(add, { timeout: 3000 });
  else setTimeout(add, 1500);
}

function clarity(...args: unknown[]) {
  const w = win();
  if (!w.clarity) {
    // Clarity's queueing stub, written out instead of injected inline.
    const c = function (...a: unknown[]) {
      (c.q = c.q ?? []).push(a);
    } as Clarity;
    w.clarity = c;
  }
  w.clarity(...args);
}

function gtag(...args: unknown[]) {
  const w = win();
  w.dataLayer = w.dataLayer ?? [];
  if (!w.gtag) {
    // gtag.js reads `arguments` objects off the data layer, not arrays.
    w.gtag = function () {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
  }
  w.gtag(...args);
}

function fbq(...args: unknown[]) {
  const w = win();
  if (!w.fbq) {
    // Meta's standard queueing stub, written out instead of injected inline.
    const f = function (...a: unknown[]) {
      if (f.callMethod) f.callMethod(...a);
      else f.queue.push(a);
    } as Fbq;
    f.push = f;
    f.loaded = true;
    f.version = "2.0";
    f.queue = [];
    w.fbq = f;
    w._fbq = f;
  }
  w.fbq(...args);
}

function here() {
  return {
    path: location.pathname,
    priv: isPrivate(location.pathname, location.search),
    page: cleanLocation(location.origin, location.pathname, location.search),
  };
}

/**
 * Load whatever the choice allows. A page opened with a private address (a
 * token from an email, an order page) loads nothing; the next clean page does.
 */
function ensureLoaded(consent: Consent | null) {
  const allow = allowedVendors(TAGS, consent, isOptedOut());
  const { priv, page } = here();
  if (priv) return allow;
  const google = allow.ga4 || allow.gtm;
  if (google && !loaded.google) {
    loaded.google = true;
    gtag("consent", "default", consentMode(consent));
  }
  if (allow.gtm && !loaded.gtm) {
    loaded.gtm = true;
    win().dataLayer!.push({ "gtm.start": Date.now(), event: "gtm.js" });
    script(`https://www.googletagmanager.com/gtm.js?id=${TAGS.gtm}`);
  }
  if (allow.ga4 && !loaded.ga4) {
    loaded.ga4 = true;
    gtag("js", new Date());
    gtag("config", TAGS.ga4, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: page,
      page_referrer: cleanReferrer(document.referrer),
    });
    script(`https://www.googletagmanager.com/gtag/js?id=${TAGS.ga4}`);
  }
  if (allow.metaPixel && !loaded.metaPixel) {
    loaded.metaPixel = true;
    fbq("set", "autoConfig", false, TAGS.metaPixel);
    win().fbq!.disablePushState = true; // we send page views ourselves
    fbq("consent", "grant");
    fbq("init", TAGS.metaPixel);
    script("https://connect.facebook.net/en_US/fbevents.js");
  }
  // Recordings start only on catalogue and content pages (D-114); fields
  // with personal details are masked wherever the visitor goes next.
  if (
    allow.clarity &&
    !loaded.clarity &&
    recordable(location.pathname, location.search)
  ) {
    loaded.clarity = true;
    clarity("consent");
    script(`https://www.clarity.ms/tag/${TAGS.clarity}`);
  }
  return allow;
}

const COOKIES = {
  analytics: ["_ga", "_gid", "_gat", "_clck", "_clsk"],
  marketing: ["_fbp", "_fbc", "_gcl"],
};

function clearCookies(prefixes: string[]) {
  const host = location.hostname;
  const domains = [
    "",
    host,
    `.${host}`,
    `.${host.split(".").slice(-2).join(".")}`,
  ];
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0]?.trim();
    if (!name || !prefixes.some((p) => name.startsWith(p))) continue;
    for (const d of domains)
      document.cookie = `${name}=; Max-Age=0; path=/${d ? `; domain=${d}` : ""}`;
  }
}

/** Record the visitor's choice and act on it at once. */
export function chooseConsent(analytics: boolean, marketing: boolean) {
  const consent = consentOf(analytics, marketing, new Date());
  try {
    localStorage.setItem(KEY, JSON.stringify(consent));
  } catch {
    /* private mode: the choice lasts for this page */
  }
  if (loaded.google) gtag("consent", "update", consentMode(consent));
  if (loaded.metaPixel) fbq("consent", marketing ? "grant" : "revoke");
  if (!analytics) clearCookies(COOKIES.analytics);
  if (!marketing) clearCookies(COOKIES.marketing);
  const allow = ensureLoaded(consent);
  if (allow.ga4 || allow.gtm || allow.metaPixel)
    forwardPageView(location.pathname);
  listeners.forEach((f) => f());
}

/** GTM's GA4 convention: clear the last ecommerce object, then push. */
function pushEcommerce(event: string, ecommerce: Record<string, unknown>) {
  const dl = win().dataLayer!;
  dl.push({ ecommerce: null });
  dl.push({ event, ecommerce });
}

/** A page view, with a clean address, to every vendor allowed to see it. */
export function forwardPageView(path: string) {
  if (typeof window === "undefined") return;
  const allow = ensureLoaded(currentConsent());
  const h = here();
  if (h.priv) {
    // GA4 gets the pattern, never the address; the others get nothing.
    if (allow.ga4 && loaded.ga4)
      gtag("event", "page_view", {
        page_location: h.page,
        page_title: siteConfig.brand.name,
      });
    return;
  }
  if (allow.ga4 && loaded.ga4)
    gtag("event", "page_view", {
      page_location: h.page,
      // After in-app navigation the new title may not be in yet; send none.
      ...(document.title ? { page_title: document.title } : {}),
    });
  if (allow.gtm && loaded.gtm)
    win().dataLayer!.push({
      event: "page_view",
      page_location: h.page,
      page_path: cleanPath(path),
    });
  if (allow.metaPixel && loaded.metaPixel) fbq("track", "PageView");
}

/** One of our events, mapped for each vendor that takes it. */
export function forwardEvent(name: BrowserEvent, props: EventProps) {
  if (typeof window === "undefined") return;
  const allow = ensureLoaded(currentConsent());
  const priv = here().priv;
  const ga = gaEvent(name, props);
  if (ga && allow.ga4 && loaded.ga4) gtag("event", ga[0], ga[1]);
  if (ga && allow.gtm && loaded.gtm && !priv) pushEcommerce(ga[0], ga[1]);
  const meta = metaEvent(name, props);
  if (
    meta &&
    meta[0] !== "PageView" &&
    allow.metaPixel &&
    loaded.metaPixel &&
    !priv
  )
    fbq("track", meta[0], meta[1]);
}

/** Sent from the checkout page once the order exists (before leaving it). */
export function forwardPurchase(
  order: { orderNumber: string; total: string; currency: string },
  lines: { productId: string; quantity: number }[],
) {
  if (typeof window === "undefined") return;
  const allow = ensureLoaded(currentConsent());
  const { ga, meta } = purchaseEvents(order, lines);
  if (allow.ga4 && loaded.ga4) gtag("event", ga[0], ga[1]);
  if (allow.gtm && loaded.gtm) pushEcommerce(ga[0], ga[1]);
  if (allow.metaPixel && loaded.metaPixel)
    fbq("track", meta[0], meta[1], { eventID: order.orderNumber });
}
