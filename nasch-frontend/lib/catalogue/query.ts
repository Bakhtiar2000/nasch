import { siteConfig } from "@/site.config";
import { PRODUCT_BADGES, type ProductBadge } from "./badges";

/** The shop's filter state lives in the URL: shareable, back-button-safe, server-rendered. */
export interface ListParams {
  q?: string;
  sort?: string;
  page: number;
  inStock?: boolean;
  /** Only products with this shop label (D-73). */
  badge?: ProductBadge;
  priceMin?: string;
  priceMax?: string;
  /** `key` keeps any of the values; `!key` is "free from" them (D-102). */
  filters: Record<string, string[]>;
}

/** The filter-map key for a facet: "free from" facets are kept as `!key`. */
export const filterKey = (a: { key: string; mode?: string }) =>
  a.mode === "exclude" ? `!${a.key}` : a.key;

/** `f_key` / `x_key` in a query string. */
const param = (key: string) =>
  key.startsWith("!") ? `x_${key.slice(1)}` : `f_${key}`;

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) =>
  Array.isArray(v) ? v[0] : v;
export const SORTS = [
  "featured",
  "newest",
  "price_asc",
  "price_desc",
  "name",
] as const;

const num = (v?: string) =>
  v && /^\d{1,9}(\.\d{1,2})?$/.test(v) ? v : undefined;

export function parseSearchParams(sp: SP): ListParams {
  const filters: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(sp)) {
    if (!k.startsWith("f_") && !k.startsWith("x_")) continue;
    const vals = (Array.isArray(v) ? v.join(",") : (v ?? ""))
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[\w.-]{1,41}$/.test(s));
    if (vals.length && /^[a-z][a-z0-9_]{1,40}$/.test(k.slice(2)))
      filters[(k.startsWith("x_") ? "!" : "") + k.slice(2)] = vals.slice(0, 20);
  }
  const sort = first(sp.sort);
  const page = Number(first(sp.page));
  const badge = first(sp.badge);
  return {
    q: first(sp.q)?.trim().slice(0, 120) || undefined,
    sort:
      sort && (SORTS as readonly string[]).includes(sort) ? sort : undefined,
    page: Number.isInteger(page) && page > 0 && page < 1000 ? page : 1,
    inStock: first(sp.inStock) === "true" ? true : undefined,
    badge: (PRODUCT_BADGES as readonly string[]).includes(badge ?? "")
      ? (badge as ProductBadge)
      : undefined,
    priceMin: num(first(sp.priceMin)),
    priceMax: num(first(sp.priceMax)),
    filters,
  };
}

/** Query string for the backend. `scope` is fixed by the page (category/collection/featured). */
export function toApiQuery(
  p: ListParams,
  scope: { category?: string; collection?: string; featured?: boolean } = {},
  pageSize: number = siteConfig.catalogue.pageSize,
): string {
  const u = new URLSearchParams();
  if (scope.category) u.set("category", scope.category);
  if (scope.collection) u.set("collection", scope.collection);
  if (scope.featured) u.set("featured", "true");
  if (p.q) u.set("q", p.q);
  if (p.sort) u.set("sort", p.sort);
  if (p.inStock) u.set("inStock", "true");
  if (p.badge) u.set("badge", p.badge);
  if (p.priceMin) u.set("priceMin", p.priceMin);
  if (p.priceMax) u.set("priceMax", p.priceMax);
  for (const [k, v] of Object.entries(p.filters)) u.set(param(k), v.join(","));
  u.set("pageNumber", String(p.page));
  u.set("pageSize", String(pageSize));
  return u.toString();
}

/** Query string for the page URL (no scope, no page size). */
export function toUrlQuery(p: ListParams): string {
  const u = new URLSearchParams();
  if (p.q) u.set("q", p.q);
  if (p.sort) u.set("sort", p.sort);
  if (p.inStock) u.set("inStock", "true");
  if (p.badge) u.set("badge", p.badge);
  if (p.priceMin) u.set("priceMin", p.priceMin);
  if (p.priceMax) u.set("priceMax", p.priceMax);
  for (const [k, v] of Object.entries(p.filters)) u.set(param(k), v.join(","));
  if (p.page > 1) u.set("page", String(p.page));
  const s = u.toString();
  return s ? `?${s}` : "";
}

/** Toggling a filter resets paging. */
export function toggleFilter(
  p: ListParams,
  key: string,
  value: string,
): ListParams {
  const cur = p.filters[key] ?? [];
  const next = cur.includes(value)
    ? cur.filter((v) => v !== value)
    : [...cur, value];
  const filters = { ...p.filters };
  if (next.length) filters[key] = next;
  else delete filters[key];
  return { ...p, filters, page: 1 };
}

export const activeFilterCount = (p: ListParams) =>
  Object.values(p.filters).reduce((n, v) => n + v.length, 0) +
  (p.inStock ? 1 : 0) +
  (p.badge ? 1 : 0) +
  (p.priceMin || p.priceMax ? 1 : 0);

/**
 * The page numbers a pager shows: the first, the last, and two either side of
 * the current one, with `null` where a run is skipped.
 */
export function pageList(current: number, total: number): (number | null)[] {
  const keep = new Set([1, total]);
  for (let p = current - 2; p <= current + 2; p++)
    if (p >= 1 && p <= total) keep.add(p);
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1)
      out.push(p - sorted[i - 1] === 2 ? p - 1 : null);
    out.push(p);
  });
  return out;
}
