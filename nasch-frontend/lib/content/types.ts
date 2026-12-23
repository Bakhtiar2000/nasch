/** Content as the API serves it (M-45, D-51): typed blocks of plain text. */
export type Block =
  | { type: "heading"; text: string; level: 2 | 3 }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[]; ordered: boolean }
  | { type: "quote"; text: string; cite?: string }
  | { type: "image"; url: string; alt: string; caption?: string }
  | { type: "link"; label: string; href: string }
  | { type: "faq"; question: string; answer: string };

export type BlockType = Block["type"];

export interface PublicContent {
  kind: "PAGE" | "POST";
  slug: string;
  title: string;
  summary: string | null;
  blocks: Block[];
  /** The language the blocks are in (the other one when this one has none). */
  blocksLocale: "bn" | "en";
  coverUrl: string | null;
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
  placement: "HERO" | "PROMO";
  title: string;
  text: string | null;
  cta: string | null;
  href: string | null;
  imageUrl: string | null;
}

export const HOME_SECTIONS = [
  "hero",
  "promos",
  "categories",
  "featured",
  "collections",
  "posts",
  "newsletter",
] as const;
export type HomeSectionKey = (typeof HOME_SECTIONS)[number];

export interface HomeContent {
  sections: HomeSectionKey[];
  hero: PublicBanner | null;
  promos: PublicBanner[];
  posts: ContentCard[];
}

/** A link staff put in the header or footer (D-58), in the reader's language. */
export interface MenuLink {
  label: string;
  href: string;
}

export interface Menus {
  header: MenuLink[];
  footer: MenuLink[];
}
