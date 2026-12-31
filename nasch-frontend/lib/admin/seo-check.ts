import { siteConfig } from "@/site.config";

/**
 * What the console's SEO panel shows staff (M-53): the title and snippet a
 * search engine is likely to show, and plain-language advice. Advice only:
 * nothing here blocks a save.
 */

/** Google shows about this many characters of a title before cutting it. */
export const SEO_TITLE_MAX = 60;
/** …and of a description, on a desktop result. */
export const SEO_DESCRIPTION_MAX = 160;
/** Shorter than this and search engines tend to write their own. */
export const SEO_DESCRIPTION_MIN = 50;

/** The title tag as the storefront writes it (root layout template). */
export function pageTitle(title: string): string {
  const t = title.trim();
  return t ? `${t} · ${siteConfig.brand.name}` : siteConfig.brand.name;
}

/** Text cut where a search result would cut it, on a word, with an ellipsis. */
export function clip(text: string, max: number): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export interface SeoInput {
  /** The page's own title (before the brand is added). */
  title: string;
  description: string;
  /** Alt text of each photo, when the page has photos. */
  imageAlts?: string[];
  noindex?: boolean;
}

export interface SeoAdvice {
  level: "ok" | "warn";
  text: string;
}

export function seoAdvice(input: SeoInput): SeoAdvice[] {
  const out: SeoAdvice[] = [];
  const title = input.title.trim();
  const full = pageTitle(title);
  if (!title)
    out.push({
      level: "warn",
      text: "Add a title: the page shows only the shop name.",
    });
  else if (full.length > SEO_TITLE_MAX)
    out.push({
      level: "warn",
      text: `The title is ${full.length} characters with the shop name; search results cut it after about ${SEO_TITLE_MAX}.`,
    });
  else out.push({ level: "ok", text: "Title length is good." });

  const description = input.description.trim();
  if (!description)
    out.push({
      level: "warn",
      text: "Add a description: without one, search engines pick any text from the page.",
    });
  else if (description.length < SEO_DESCRIPTION_MIN)
    out.push({
      level: "warn",
      text: `The description is short (${description.length} characters); aim for ${SEO_DESCRIPTION_MIN}–${SEO_DESCRIPTION_MAX}.`,
    });
  else if (description.length > SEO_DESCRIPTION_MAX)
    out.push({
      level: "warn",
      text: `The description is ${description.length} characters; search results cut it after about ${SEO_DESCRIPTION_MAX}.`,
    });
  else out.push({ level: "ok", text: "Description length is good." });

  if (input.imageAlts) {
    const missing = input.imageAlts.filter((a) => !a.trim()).length;
    if (!input.imageAlts.length)
      out.push({
        level: "warn",
        text: "Add a photo: shopping results and shared links need one.",
      });
    else if (missing)
      out.push({
        level: "warn",
        text: `${missing} of ${input.imageAlts.length} photos ${missing === 1 ? "has" : "have"} no alt text. Describe what each shows; it helps image search and screen readers.`,
      });
    else out.push({ level: "ok", text: "Every photo has alt text." });
  }

  if (input.noindex)
    out.push({
      level: "warn",
      text: "Hidden from search engines: it opens by its address but is not listed in search results or the sitemap.",
    });
  return out;
}
