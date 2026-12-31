/**
 * Real-visitor page speed (M-55, D-86). Only the kind of page is reported,
 * as a route pattern, never the address: an order or search address can
 * carry a person's details. The API keeps patterns from the same list.
 */

const FIXED = new Set([
  "/",
  "/shop",
  "/search",
  "/collections",
  "/cart",
  "/checkout",
  "/track",
  "/blog",
  "/account",
  "/custom-orders",
]);

const DYNAMIC: [RegExp, string][] = [
  [/^\/product\/[^/]+$/, "/product/[slug]"],
  [/^\/collection\/[^/]+$/, "/collection/[slug]"],
  [/^\/category\/[^/]+$/, "/category/[slug]"],
  [/^\/order\/[^/]+$/, "/order/[number]"],
  [/^\/blog\/[^/]+$/, "/blog/[slug]"],
  [/^\/account(\/.*)?$/, "/account"],
];

/** The route pattern for a storefront address; "other" when unsure. */
export function routeKey(url: string): string {
  let path: string;
  try {
    path = new URL(url, "http://x").pathname;
  } catch {
    return "other";
  }
  if (path.length > 1) path = path.replace(/\/+$/, "");
  if (FIXED.has(path)) return path;
  for (const [re, key] of DYNAMIC) if (re.test(path)) return key;
  // One segment that is not a shop route: a content page (D-51).
  if (/^\/[^/]+$/.test(path)) return "/[page]";
  return "other";
}

export const VITALS = ["LCP", "INP", "CLS", "FCP", "TTFB"] as const;
export type VitalName = (typeof VITALS)[number];

export interface VitalSample {
  name: VitalName;
  value: number;
  route: string;
  device: "MOBILE" | "DESKTOP";
}

const isVital = (n: string): n is VitalName =>
  (VITALS as readonly string[]).includes(n);

/** A sample from a `useReportWebVitals` metric, or null for other measures. */
export function sampleOf(
  metric: { name: string; value: number; navigationURL?: string },
  fallbackUrl: string,
  mobile: boolean,
): VitalSample | null {
  if (!isVital(metric.name) || !Number.isFinite(metric.value)) return null;
  return {
    name: metric.name,
    // CLS keeps 4 decimals; times are whole milliseconds.
    value:
      metric.name === "CLS"
        ? Math.round(metric.value * 10_000) / 10_000
        : Math.round(metric.value),
    route: routeKey(metric.navigationURL || fallbackUrl),
    device: mobile ? "MOBILE" : "DESKTOP",
  };
}
