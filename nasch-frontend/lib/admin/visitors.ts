/**
 * Console wording for the visitor reports (D-114). Pure, so the sentences
 * staff read are pinned by tests rather than scattered through components.
 */
import { formatMoney } from "@/lib/format";
import type { InterestLevel, TimelineEvent } from "@/lib/store/report-api";

export const LEVELS: Record<
  InterestLevel,
  { label: string; tone: "bad" | "warn" | "good" | "neutral" }
> = {
  HOT: { label: "Hot", tone: "bad" },
  WARM: { label: "Warm", tone: "warn" },
  ORDERED: { label: "Ordered", tone: "good" },
  BROWSING: { label: "Browsing", tone: "neutral" },
};

/** "45 s", "3 min", "1 h 5 min": time on screen, rounded to what matters. */
export function duration(seconds: number): string {
  if (seconds < 60) return `${Math.max(0, Math.round(seconds))} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "42%", or a dash when there is nothing to compare with. */
export const percent = (r: number | null) => (r === null ? "—" : `${r}%`);

const product = (e: TimelineEvent) =>
  e.product?.name ?? (e.product ? "a product no longer listed" : "a product");
const where = (e: TimelineEvent) => e.path ?? "a page";

/** One line of a visitor's history, as staff read it. */
export function describe(e: TimelineEvent): string {
  switch (e.name) {
    case "page_view":
      return `Opened ${where(e)}`;
    case "view_item":
      return `Looked at ${product(e)}`;
    case "view_item_list":
      return `Browsed ${e.listName ?? where(e)}`;
    case "select_item":
      return `Picked ${product(e)} from a list`;
    case "search":
      return e.searchTerm ? `Searched for “${e.searchTerm}”` : "Searched";
    case "add_to_wishlist":
      return `Saved ${product(e)} to the wishlist`;
    case "add_to_cart":
      return `Added ${e.quantity && e.quantity > 1 ? `${e.quantity} × ` : ""}${product(e)} to the basket`;
    case "remove_from_cart":
      return `Took ${product(e)} out of the basket`;
    case "view_cart":
      return "Opened the basket";
    case "begin_checkout":
      return "Started checkout";
    case "add_shipping_info":
      return "Chose where to deliver";
    case "add_payment_info":
      return "Chose how to pay";
    case "purchase":
      return `Placed order ${e.orderNumber ?? ""}${e.value ? ` (${formatMoney(e.value)})` : ""}`.trim();
    case "refund":
      return `Was refunded${e.value ? ` ${formatMoney(e.value)}` : ""}`;
    case "generate_lead":
      return "Sent an inquiry";
    case "subscribe_newsletter":
      return "Joined the newsletter";
    case "scroll":
      return `Scrolled ${e.scrollPercent ?? "?"}% down ${e.product ? product(e) : where(e)}`;
    case "user_engagement":
      return `Spent ${duration(e.engagedSeconds ?? 0)} on ${e.product ? product(e) : where(e)}`;
    default:
      return e.name;
  }
}

/** Where a visit came from, when the event says: "facebook / cpc · eid". */
export function sourceOf(e: {
  source: string | null;
  medium?: string | null;
  campaign?: string | null;
}): string | null {
  if (!e.source) return null;
  const base = e.medium ? `${e.source} / ${e.medium}` : e.source;
  return e.campaign ? `${base} · ${e.campaign}` : base;
}

/**
 * A timeline split into visits, newest first, each with its own events in
 * the order they came (newest first too).
 */
export function visits(timeline: TimelineEvent[]) {
  const out: { visit: string; events: TimelineEvent[] }[] = [];
  for (const e of timeline) {
    const key = e.visit ?? "none";
    const last = out[out.length - 1];
    if (last && last.visit === key) last.events.push(e);
    else out.push({ visit: key, events: [e] });
  }
  return out;
}
