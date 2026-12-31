import type { RichDoc } from "@/lib/rich-text";

/** Content as the API serves it (M-45, D-51): typed blocks; never HTML. */
export type Block =
  | { type: "heading"; text: string; level: 2 | 3 }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[]; ordered: boolean }
  | { type: "quote"; text: string; cite?: string }
  | { type: "image"; url: string; alt: string; caption?: string }
  | { type: "link"; label: string; href: string }
  | { type: "faq"; question: string; answer: string }
  | { type: "rich"; doc: RichDoc };

export type BlockType = Block["type"];

export interface PublicContent {
  kind: "PAGE" | "POST";
  slug: string;
  title: string;
  summary: string | null;
  blocks: Block[];
  coverUrl: string | null;
  /** Kept out of search engines by staff (D-84). */
  noindex?: boolean;
  publishedAt: string;
  updatedAt: string;
}

export interface ContentCard {
  slug: string;
  title: string;
  summary: string | null;
  coverUrl: string | null;
  publishedAt: string;
}

export interface PublicBanner {
  id: string;
  placement: "HERO" | "PROMO" | "PAGE";
  pageKey?: string | null;
  title: string;
  text: string | null;
  cta: string | null;
  href: string | null;
  imageUrl: string | null;
}

/**
 * The storefront pages that can carry a staff banner at the top (D-74). The
 * API holds the same list (content-rules.ts, PAGE_BANNER_KEYS).
 */
export const PAGE_BANNER_KEYS = [
  "shop",
  "collections",
  "blog",
  "custom-orders",
  "track",
  "search",
  "cart",
  "account",
] as const;
export type PageBannerKey = (typeof PAGE_BANNER_KEYS)[number];

export const PAGE_BANNER_LABEL: Record<PageBannerKey, string> = {
  shop: "Shop (all products)",
  collections: "Collections (and each collection)",
  blog: "Journal (and each post)",
  "custom-orders": "Custom orders",
  track: "Track an order",
  search: "Search",
  cart: "Basket",
  account: "Account pages",
};

/**
 * The homepage's section types (D-81). The API holds what each one stores
 * (home-sections.ts) and serves it to the console; the storefront draws them
 * (components/home).
 */
export const HOME_SECTION_TYPES = [
  "hero",
  "ribbon",
  "products",
  "collections",
  "categories",
  "promos",
  "split",
  "story",
  "tiles",
  "imageBanner",
  "features",
  "testimonials",
  "faq",
  "text",
  "gallery",
  "posts",
  "newsletter",
] as const;
export type HomeSectionType = (typeof HOME_SECTION_TYPES)[number];

/** One switched-on section, its settings already checked by the API. */
export interface HomeSectionView {
  id: string;
  type: HomeSectionType;
  settings: Record<string, unknown>;
}

export interface HomeContent {
  sections: HomeSectionView[];
  /** Every live hero banner (the slider shows them in turn). */
  heroes: PublicBanner[];
  hero: PublicBanner | null;
  promos: PublicBanner[];
  posts: ContentCard[];
}

/** A link staff put in the header or footer (D-58). */
export interface MenuLink {
  label: string;
  href: string;
}

export interface Menus {
  header: MenuLink[];
  footer: MenuLink[];
}
