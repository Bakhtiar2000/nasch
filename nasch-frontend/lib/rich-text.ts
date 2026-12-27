import { siteConfig } from "@/site.config";

/**
 * Rich text as the API stores it (D-76, nasch-backend rich-text.ts): typed
 * JSON, never HTML. The console's editor turns what is typed into this; the
 * storefront renders it as React elements, so text can never become markup.
 */

export const MARKS = ["bold", "italic", "underline", "strike"] as const;
export type Mark = (typeof MARKS)[number];

export const TEXT_COLORS = ["burgundy", "caramel", "gold", "sage"] as const;
export type TextColor = (typeof TEXT_COLORS)[number];

export type Align = "center" | "right";

export type RichSpan = {
  text: string;
  marks?: Mark[];
  color?: TextColor;
  href?: string;
};

export type RichNode =
  | { type: "paragraph"; align?: Align; spans: RichSpan[] }
  | { type: "heading"; level: 2 | 3; align?: Align; spans: RichSpan[] }
  | { type: "list"; ordered: boolean; items: RichSpan[][] }
  | { type: "quote"; spans: RichSpan[] }
  | { type: "rule" };

export type RichDoc = RichNode[];

/** The colour a stored colour name paints, body-text safe (site.config.ts). */
export const COLOR_HEX: Record<TextColor, string> =
  siteConfig.brand.richTextColors;

/** The words of a document, one line per block. */
export function plainText(doc: RichDoc): string {
  const line = (spans: RichSpan[]) => spans.map((s) => s.text).join("");
  return doc
    .map((n) =>
      n.type === "rule"
        ? ""
        : n.type === "list"
          ? n.items.map(line).join("\n")
          : line(n.spans),
    )
    .filter(Boolean)
    .join("\n");
}

/** Visible characters, as the API counts them against its limit. */
export const charCount = (doc: RichDoc) =>
  plainText(doc).replace(/\n/g, "").length;

export const isEmptyDoc = (doc: RichDoc) =>
  !doc.some((n) => n.type === "rule") && plainText(doc).trim() === "";

/** A one-paragraph document, for content that started as plain text. */
export const docFromText = (text: string): RichDoc =>
  text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ type: "paragraph", spans: [{ text: p }] }));

const ESC: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

function spanHtml(s: RichSpan): string {
  let h = esc(s.text).replace(/\n/g, "<br>");
  const marks = new Set(s.marks);
  if (marks.has("strike")) h = `<s>${h}</s>`;
  if (marks.has("underline")) h = `<u>${h}</u>`;
  if (marks.has("italic")) h = `<em>${h}</em>`;
  if (marks.has("bold")) h = `<strong>${h}</strong>`;
  if (s.color) h = `<span style="color:${COLOR_HEX[s.color]}">${h}</span>`;
  if (s.href) h = `<a href="${esc(s.href)}">${h}</a>`;
  return h;
}

const spansHtml = (spans: RichSpan[]) => spans.map(spanHtml).join("") || "<br>";
const alignAttr = (a?: Align) => (a ? ` style="text-align:${a}"` : "");

/**
 * HTML for the editor's own surface only, never for a page: every piece of
 * text is escaped, and the editor reads it back through `domToDoc`.
 */
export function docToEditorHtml(doc: RichDoc): string {
  if (!doc.length) return "<p><br></p>";
  return doc
    .map((n) => {
      switch (n.type) {
        case "paragraph":
          return `<p${alignAttr(n.align)}>${spansHtml(n.spans)}</p>`;
        case "heading":
          return `<h${n.level}${alignAttr(n.align)}>${spansHtml(n.spans)}</h${n.level}>`;
        case "list": {
          const tag = n.ordered ? "ol" : "ul";
          const items = n.items.map((i) => `<li>${spansHtml(i)}</li>`).join("");
          return `<${tag}>${items}</${tag}>`;
        }
        case "quote":
          return `<blockquote>${spansHtml(n.spans)}</blockquote>`;
        case "rule":
          return "<hr>";
      }
    })
    .join("");
}

/** Same rule as the API: a site path or an https address. */
export function linkOk(href: string): boolean {
  if (/^\/(?![/\\])[^\s\\]*$/.test(href)) return true;
  try {
    const u = new URL(href);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
