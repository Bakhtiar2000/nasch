import { z } from "zod";
import {
  PAGE_BANNER_KEYS,
  type Block,
  type BlockType,
} from "@/lib/content/types";
import { charCount, isEmptyDoc } from "@/lib/rich-text";
import { fromDhakaInput } from "./campaigns";

/**
 * Console helpers for pages, posts, banners and redirects (M-45). The API
 * checks everything again (`content-rules.ts`); these give the editor its
 * messages before a round trip.
 */

export type ContentState = "DRAFT" | "SCHEDULED" | "LIVE";

export const STATE_LABEL: Record<ContentState, string> = {
  DRAFT: "Draft",
  SCHEDULED: "Scheduled",
  LIVE: "Live",
};

/** Same limit as the API (RICH_BLOCK_MAX_CHARS). */
export const RICH_BLOCK_MAX_CHARS = 20_000;

export const BLOCK_LABEL: Record<BlockType, string> = {
  rich: "Rich text",
  heading: "Heading",
  paragraph: "Paragraph",
  list: "List",
  quote: "Quote",
  image: "Image",
  link: "Link",
  faq: "Question & answer",
};

/** A new, empty block of a type. */
export function newBlock(type: BlockType): Block {
  switch (type) {
    case "heading":
      return { type, text: "", level: 2 };
    case "paragraph":
      return { type, text: "" };
    case "list":
      return { type, items: [""], ordered: false };
    case "quote":
      return { type, text: "" };
    case "image":
      return { type, url: "", alt: "" };
    case "link":
      return { type, label: "", href: "" };
    case "faq":
      return { type, question: "", answer: "" };
    case "rich":
      return { type, doc: [] };
  }
}

/** The list with item `i` moved one place up (-1) or down (+1). */
export function move<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Same rule as the API: a site path or an https address. */
export function hrefOk(href: string): boolean {
  if (/^\/(?![/\\])[^\s\\]*$/.test(href)) return true;
  try {
    const u = new URL(href);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** What is missing in a block, for the editor; null when it is complete. */
export function blockProblem(b: Block): string | null {
  const blank = (s: string | undefined) => !s || !s.trim();
  switch (b.type) {
    case "heading":
    case "paragraph":
    case "quote":
      return blank(b.text) ? "Write something or remove the block" : null;
    case "list":
      return b.items.some(blank) ? "Fill in or remove empty items" : null;
    case "image":
      if (blank(b.url)) return "Upload an image";
      return blank(b.alt)
        ? "Describe the image for people who cannot see it"
        : null;
    case "link":
      if (blank(b.label) || blank(b.href))
        return "A link needs a label and an address";
      return hrefOk(b.href.trim())
        ? null
        : "Use a path like /shop or an https:// address";
    case "faq":
      return blank(b.question) || blank(b.answer)
        ? "Write the question and its answer"
        : null;
    case "rich":
      if (isEmptyDoc(b.doc)) return "Write something or remove the block";
      return charCount(b.doc) > RICH_BLOCK_MAX_CHARS
        ? `Keep it to ${RICH_BLOCK_MAX_CHARS.toLocaleString("en")} characters`
        : null;
  }
}

/** The first problem, named by block number. */
export function blocksProblem(blocks: Block[]): string | null {
  for (const [i, b] of blocks.entries()) {
    const p = blockProblem(b);
    if (p) return `Block ${i + 1}: ${p}`;
  }
  return null;
}

const SLUG = /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u;

export const contentSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Give it an address")
    .max(80, "At most 80 characters")
    .regex(
      SLUG,
      "Letters and numbers joined by single hyphens, like our-story",
    ),
  titleEn: z.string().trim().min(1, "Give it a title").max(160),
  summaryEn: z.string().trim().max(300, "At most 300 characters"),
  coverUrl: z.string(),
  showInFooter: z.boolean(),
  noindex: z.boolean(),
});
export type ContentValues = z.infer<typeof contentSchema>;

/** What the editor sends (English only, D-72); empty text clears an optional field. */
export function toContentBody(v: ContentValues, blocksEn: Block[]) {
  return {
    slug: v.slug,
    titleEn: v.titleEn,
    summaryEn: v.summaryEn,
    coverUrl: v.coverUrl,
    showInFooter: v.showInFooter,
    noindex: v.noindex,
    blocksEn,
  };
}

export const bannerSchema = z
  .object({
    placement: z.enum(["HERO", "PROMO", "PAGE"]),
    /** Which page, for a banner at the top of a page (D-74). */
    pageKey: z.string(),
    titleEn: z.string().trim().min(1, "Give it a title").max(120),
    textEn: z.string().trim().max(300),
    ctaEn: z.string().trim().max(40),
    href: z
      .string()
      .trim()
      .refine(
        (h) => h === "" || hrefOk(h),
        "Use a path like /shop or an https:// address",
      ),
    imageUrl: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
    isActive: z.boolean(),
    sortOrder: z.coerce.number().int().min(0).max(1000),
  })
  .superRefine((v, ctx) => {
    const s = fromDhakaInput(v.startsAt);
    const e = fromDhakaInput(v.endsAt);
    if (s && e && e <= s)
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "The end must be after the start",
      });
    if (v.ctaEn && !v.href)
      ctx.addIssue({
        code: "custom",
        path: ["href"],
        message: "A button needs an address",
      });
    if (
      v.placement === "PAGE" &&
      !(PAGE_BANNER_KEYS as readonly string[]).includes(v.pageKey)
    )
      ctx.addIssue({
        code: "custom",
        path: ["pageKey"],
        message: "Choose the page it shows on",
      });
  });
export type BannerValues = z.input<typeof bannerSchema>;

export function toBannerBody(v: z.output<typeof bannerSchema>) {
  return {
    ...v,
    // Only a page banner names a page.
    pageKey: v.placement === "PAGE" ? v.pageKey : null,
    startsAt: fromDhakaInput(v.startsAt),
    endsAt: fromDhakaInput(v.endsAt),
  };
}

export const redirectSchema = z.object({
  fromPath: z
    .string()
    .trim()
    .regex(/^\/[^\s?#]+$/, "An old path such as /product/old-name"),
  toPath: z
    .string()
    .trim()
    .refine(hrefOk, "A path such as /product/new-name or an https:// address"),
  permanent: z.boolean(),
});
export type RedirectValues = z.infer<typeof redirectSchema>;

/** Same bounds as the API's `cleanMenu` (D-58). */
export const MAX_MENU_ITEMS = 12;

/** A whole menu; a problem names the row as staff count it (from 1). */
export const menuSchema = z
  .array(
    z.object({
      labelEn: z
        .string()
        .trim()
        .min(1, "Give it a label")
        .max(40, "Keep the label to 40 characters"),
      href: z
        .string()
        .trim()
        .refine(hrefOk, "Use a path like /shop or an https:// address"),
    }),
  )
  .max(MAX_MENU_ITEMS, `A menu holds at most ${MAX_MENU_ITEMS} links`);
export type MenuItemValues = z.input<typeof menuSchema>[number];

/** The first problem in a menu, as "Link 2: …", or null. */
export function menuProblem(items: MenuItemValues[]): string | null {
  const r = menuSchema.safeParse(items);
  if (r.success) return null;
  const issue = r.error.issues[0];
  const row = issue.path[0];
  return typeof row === "number"
    ? `Link ${row + 1}: ${issue.message}`
    : issue.message;
}
