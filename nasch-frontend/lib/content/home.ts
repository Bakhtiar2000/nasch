import type { HomeSectionView } from "./types";

/**
 * Reading a homepage section's settings (D-81). The API has already checked
 * them against the section's type, but the storefront still reads every
 * value defensively: a wrong shape falls back to the standard, it never
 * breaks the page.
 */
export type Settings = Record<string, unknown>;

const isObj = (v: unknown): v is Settings =>
  !!v && typeof v === "object" && !Array.isArray(v);

export function read(s: Settings) {
  return {
    /** Words, or null when blank (the caller then shows its standard words). */
    text(k: string): string | null {
      const v = s[k];
      return typeof v === "string" && v.trim() ? v : null;
    },
    pick<T extends string>(k: string, allowed: readonly T[], def: T): T {
      return allowed.includes(s[k] as T) ? (s[k] as T) : def;
    },
    num(k: string, def: number, min: number, max: number): number {
      const v = s[k];
      return Number.isInteger(v)
        ? Math.min(max, Math.max(min, v as number))
        : def;
    },
    bool(k: string, def: boolean): boolean {
      return typeof s[k] === "boolean" ? (s[k] as boolean) : def;
    },
    list(k: string): Settings[] {
      const v = s[k];
      return Array.isArray(v) ? v.filter(isObj) : [];
    },
    raw(k: string): unknown {
      return s[k];
    },
  };
}
export type Reader = ReturnType<typeof read>;

/** A section's or row's link, when both its words and its address are there. */
export function linkOf(
  r: Reader,
  n: "" | "2" = "",
): { label: string; href: string } | null {
  const label = r.text(`link${n}Label`);
  const href = r.text(`link${n}Href`);
  return label && href ? { label, href } : null;
}

export const PRODUCT_LABELS = [
  "BEST_SELLER",
  "NEW_ARRIVAL",
  "LIMITED_EDITION",
  "GIFT_PICK",
] as const;
const SOURCES = [
  "featured",
  ...PRODUCT_LABELS,
  "newest",
  "collection",
] as const;
export type ShelfSource = (typeof SOURCES)[number];

/**
 * Where a product shelf takes its products from: the catalogue API's query,
 * and the shop page that lists all of them. Null when it cannot be asked.
 */
export function shelfQuery(
  r: Reader,
): { source: ShelfSource; api: string; href: string } | null {
  const source = r.pick("source", SOURCES, "featured");
  const count = r.num("count", 8, 2, 12);
  const n = `pageSize=${count}`;
  switch (source) {
    case "featured":
      return { source, api: `featured=true&${n}&sort=featured`, href: "/shop" };
    case "newest":
      return { source, api: `sort=newest&${n}`, href: "/shop?sort=newest" };
    case "collection": {
      const slug = r.text("collection");
      if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
      return {
        source,
        api: `collection=${slug}&${n}`,
        href: `/collection/${slug}`,
      };
    }
    default:
      return {
        source,
        api: `badge=${source}&${n}`,
        href: `/shop?badge=${source}`,
      };
  }
}

/** The homepage when the API cannot answer: the standard sections, standard words. */
export const DEFAULT_SECTIONS: HomeSectionView[] = [
  { id: "default-hero", type: "hero", settings: {} },
  { id: "default-ribbon", type: "ribbon", settings: {} },
  {
    id: "default-featured",
    type: "products",
    settings: { source: "featured" },
  },
  {
    id: "default-best",
    type: "products",
    settings: { source: "BEST_SELLER" },
  },
  { id: "default-collections", type: "collections", settings: {} },
  { id: "default-newsletter", type: "newsletter", settings: {} },
];
