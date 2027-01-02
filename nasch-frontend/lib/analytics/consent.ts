/**
 * Third-party tags (M-44, D-23): GA4, Google Tag Manager and the Meta Pixel are
 * extra, never the source of truth, and load only after the visitor says yes.
 * Pure rules here; loading and forwarding live in `vendors.ts`.
 *
 * - Analytics consent loads GA4 and GTM; marketing consent loads the Pixel.
 * - Nothing loads, and no banner shows, with Global Privacy Control or Do Not
 *   Track on, or when no tag is configured.
 * - Vendors get no personal data: no names, phones, emails, ids of people; the
 *   page address goes without its query (UTM kept), order pages collapse to a
 *   pattern, and a search term that looks like a phone or an email is dropped.
 * - Tokens arrive only on a full page load from an email/SMS link, so a page
 *   loaded with a private address never loads a vendor; it can load later,
 *   once the visitor moves to a clean page.
 */
import type { BrowserEvent, EventProps } from "./core";

export interface Tags {
  ga4?: string;
  gtm?: string;
  metaPixel?: string;
  /** Microsoft Clarity: heatmaps and recordings (D-114), a "measurement" tag. */
  clarity?: string;
}

const GA4 = /^G-[A-Z0-9]{4,16}$/;
const GTM = /^GTM-[A-Z0-9]{4,12}$/;
const PIXEL = /^\d{6,20}$/;
const CLARITY = /^[a-z0-9]{6,20}$/;

/** The configured tags; a malformed id is treated as absent, not loaded. */
export function tagsFrom(env: {
  ga4?: string;
  gtm?: string;
  metaPixel?: string;
  clarity?: string;
}): Tags {
  const t: Tags = {};
  const ga4 = env.ga4?.trim();
  const gtm = env.gtm?.trim();
  const px = env.metaPixel?.trim();
  const cl = env.clarity?.trim();
  if (ga4 && GA4.test(ga4)) t.ga4 = ga4;
  if (gtm && GTM.test(gtm)) t.gtm = gtm;
  if (px && PIXEL.test(px)) t.metaPixel = px;
  if (cl && CLARITY.test(cl)) t.clarity = cl;
  return t;
}

export const hasTags = (t: Tags) =>
  !!(t.ga4 || t.gtm || t.metaPixel || t.clarity);
export const hasAnalyticsTags = (t: Tags) => !!(t.ga4 || t.gtm || t.clarity);

export interface Consent {
  v: 1;
  analytics: boolean;
  marketing: boolean;
  /** When the choice was made (ISO); a choice is asked again after a year. */
  at: string;
}

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export function readConsent(raw: string | null, now: number): Consent | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<Consent>;
    if (
      c.v !== 1 ||
      typeof c.analytics !== "boolean" ||
      typeof c.marketing !== "boolean" ||
      typeof c.at !== "string"
    )
      return null;
    const at = Date.parse(c.at);
    if (!Number.isFinite(at) || at > now + 60_000 || now - at > YEAR_MS)
      return null;
    return { v: 1, analytics: c.analytics, marketing: c.marketing, at: c.at };
  } catch {
    return null;
  }
}

export function consentOf(
  analytics: boolean,
  marketing: boolean,
  now: Date,
): Consent {
  return { v: 1, analytics, marketing, at: now.toISOString() };
}

/** Ask only when there is something to ask about and nobody has answered. */
export function needsChoice(
  tags: Tags,
  consent: Consent | null,
  optedOut: boolean,
): boolean {
  return hasTags(tags) && !optedOut && consent === null;
}

/** Which vendors may run. */
export function allowedVendors(
  tags: Tags,
  consent: Consent | null,
  optedOut: boolean,
) {
  const a = !optedOut && !!consent?.analytics;
  const m = !optedOut && !!consent?.marketing;
  return {
    ga4: a && !!tags.ga4,
    gtm: a && !!tags.gtm,
    metaPixel: m && !!tags.metaPixel,
    clarity: a && !!tags.clarity,
  };
}

/** Google Consent Mode v2 signals for a choice (GTM tags read these). */
export function consentMode(consent: Consent | null) {
  const a = consent?.analytics ? "granted" : "denied";
  const m = consent?.marketing ? "granted" : "denied";
  return {
    analytics_storage: a,
    ad_storage: m,
    ad_user_data: m,
    ad_personalization: m,
  } as const;
}

const PRIVATE = /^\/(order|account|track|newsletter)(\/|$)/;

/**
 * Where Clarity may start recording (D-114): catalogue and content pages.
 * Forms with personal details (checkout, sign-in, account, inquiries) are
 * never where a recording starts, and their fields are masked besides
 * (`data-clarity-mask`), because a recording that started on the shop goes on
 * through in-app navigation and Clarity has no documented way to stop it.
 */
const NOT_RECORDED =
  /^\/(checkout|login|register|forgot-password|reset-password|accept-invite|custom-orders)(\/|$)/;
const CATALOGUE =
  /^\/(shop|collections?|category|product|search|blog|cart)?(\/|$)/;

export function recordable(path: string, search: string): boolean {
  if (isPrivate(path, search) || NOT_RECORDED.test(path)) return false;
  // Catalogue pages, or a one-segment content page (`/about`).
  return CATALOGUE.test(path) || /^\/[a-z0-9-]+$/.test(path);
}

/** A path a vendor may see: order pages collapse to a pattern. */
export function cleanPath(path: string): string {
  if (/^\/order\/[^/]+/.test(path)) return "/order/:number";
  return path;
}

/** Query keys of catalogue pages (`lib/catalogue/query.ts`): never personal. */
const CATALOGUE_KEYS = new Set([
  "sort",
  "page",
  "inStock",
  "priceMin",
  "priceMax",
]);

/**
 * A page address is private when its path belongs to a person (orders,
 * account, tracking, newsletter links) or its query carries anything but UTM,
 * catalogue filters, or a search term that cannot identify anyone. A vendor
 * that reads the address itself (the Pixel, GTM's own tags) is not loaded on,
 * and not told about, such a page.
 */
export function isPrivate(path: string, search: string): boolean {
  if (PRIVATE.test(path)) return true;
  for (const [k, v] of new URLSearchParams(search)) {
    if (k.startsWith("utm_") || k.startsWith("f_") || CATALOGUE_KEYS.has(k))
      continue;
    if (k === "q" && (v.trim() === "" || safeTerm(v) !== undefined)) continue;
    return true;
  }
  return false;
}

/** Origin + clean path + only the UTM parameters. */
export function cleanLocation(
  origin: string,
  path: string,
  search: string,
): string {
  const q = new URLSearchParams(search);
  const keep = new URLSearchParams();
  for (const [k, v] of q) if (k.startsWith("utm_")) keep.append(k, v);
  const qs = keep.toString();
  return `${origin}${cleanPath(path)}${qs ? `?${qs}` : ""}`;
}

/** Only where a referrer came from, never its path (it may hold a token). */
export function cleanReferrer(referrer: string): string | undefined {
  try {
    return referrer ? `${new URL(referrer).origin}/` : undefined;
  } catch {
    return undefined;
  }
}

/** A search term goes out unless it could identify someone. */
export function safeTerm(term: string | undefined): string | undefined {
  const t = term?.trim().slice(0, 100);
  if (!t) return undefined;
  if (t.includes("@")) return undefined;
  if (/\d{7,}/.test(t.replace(/[\s\-+().]/g, ""))) return undefined;
  return t;
}

type Params = Record<string, unknown>;

const GA_ITEM_EVENTS = new Set<BrowserEvent>([
  "view_item",
  "select_item",
  "add_to_wishlist",
  "add_to_cart",
  "remove_from_cart",
]);

/** Our event as a GA4 (or GTM dataLayer) event, or null for none. */
export function gaEvent(
  name: BrowserEvent,
  props: EventProps,
): [string, Params] | null {
  if (name === "page_view") return null; // sent with the clean address instead
  // GA measures scrolling and engagement itself.
  if (name === "scroll" || name === "user_engagement") return null;
  // Coco's greetings (D-117) are ours alone.
  if (name.startsWith("coco_")) return null;
  const p: Params = {};
  if (GA_ITEM_EVENTS.has(name) && props.productId)
    p.items = [{ item_id: props.productId, quantity: props.quantity ?? 1 }];
  if (name === "view_item_list" && props.listName)
    p.item_list_name = props.listName;
  if (name === "search") {
    const term = safeTerm(props.searchTerm);
    if (!term) return null;
    p.search_term = term;
  }
  if (
    [
      "view_cart",
      "begin_checkout",
      "add_shipping_info",
      "add_payment_info",
    ].includes(name)
  )
    p.currency = "BDT";
  return [name, p];
}

const META: Partial<Record<BrowserEvent, string>> = {
  view_item: "ViewContent",
  search: "Search",
  add_to_wishlist: "AddToWishlist",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
  add_payment_info: "AddPaymentInfo",
};

/** Our event as a Meta Pixel standard event, or null for none. */
export function metaEvent(
  name: BrowserEvent,
  props: EventProps,
): [string, Params] | null {
  if (name === "page_view") return ["PageView", {}];
  const std = META[name];
  if (!std) return null;
  const p: Params = {};
  if (props.productId) {
    p.content_ids = [props.productId];
    p.content_type = "product";
  }
  if (name === "search") {
    const term = safeTerm(props.searchTerm);
    if (!term) return null;
    p.search_string = term;
  }
  return [std, p];
}

/**
 * The purchase as each vendor wants it: order number, value, currency and the
 * basket's product ids (the same ids every other event uses) — nothing about
 * the customer.
 */
export function purchaseEvents(
  order: { orderNumber: string; total: string; currency: string },
  lines: { productId: string; quantity: number }[],
) {
  const value = Number(order.total);
  const items = lines.map((l) => ({
    item_id: l.productId,
    quantity: l.quantity,
  }));
  return {
    ga: [
      "purchase",
      {
        transaction_id: order.orderNumber,
        value,
        currency: order.currency,
        items,
      },
    ] as [string, Params],
    meta: [
      "Purchase",
      {
        value,
        currency: order.currency,
        content_ids: items.map((i) => i.item_id),
        content_type: "product",
      },
    ] as [string, Params],
  };
}
