import {
  COLOR_HEX,
  MARKS,
  TEXT_COLORS,
  linkOk,
  type Align,
  type Mark,
  type RichDoc,
  type RichSpan,
  type TextColor,
} from "./rich-text";

/**
 * Reads what is in the editor (or pasted into it) back into a rich-text
 * document (D-76). Only what the format knows survives: tags, styles,
 * classes, scripts and unknown colours from a pasted web page are dropped.
 */

interface Format {
  marks: Set<Mark>;
  color?: TextColor;
  href?: string;
}

const BLOCK = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "UL",
  "OL",
  "LI",
  "BLOCKQUOTE",
  "HR",
  "PRE",
  "SECTION",
  "ARTICLE",
  "HEADER",
  "FOOTER",
  "FIGURE",
  "TABLE",
  "TBODY",
  "THEAD",
  "TR",
  "TD",
  "TH",
]);
const SKIP = new Set([
  "SCRIPT",
  "STYLE",
  "TEMPLATE",
  "NOSCRIPT",
  "IFRAME",
  "OBJECT",
  "SVG",
  "IMG",
  "VIDEO",
  "AUDIO",
  "CANVAS",
  "BUTTON",
  "INPUT",
  "SELECT",
  "TEXTAREA",
  "HEAD",
  "TITLE",
  "META",
  "LINK",
]);

const hex = (c: string): string | null => {
  const s = c.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s))
    return `#${[...s.slice(1)].map((x) => x + x).join("")}`;
  const m = s.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return `#${m
    .slice(1, 4)
    .map((n) => Number(n).toString(16).padStart(2, "0"))
    .join("")}`;
};

/** A brand colour name for a painted colour, if it is one of ours. */
export function colorName(
  css: string | null | undefined,
): TextColor | undefined {
  if (!css) return undefined;
  const h = hex(css);
  return TEXT_COLORS.find((name) => COLOR_HEX[name].toLowerCase() === h);
}

function formatOf(el: HTMLElement, parent: Format): Format {
  const f: Format = {
    marks: new Set(parent.marks),
    color: parent.color,
    href: parent.href,
  };
  const tag = el.tagName;
  if (tag === "B" || tag === "STRONG") f.marks.add("bold");
  if (tag === "I" || tag === "EM") f.marks.add("italic");
  if (tag === "U" || tag === "INS") f.marks.add("underline");
  if (tag === "S" || tag === "STRIKE" || tag === "DEL") f.marks.add("strike");
  const st = el.style;
  if (st) {
    const w = st.fontWeight;
    if (w === "bold" || w === "bolder" || Number(w) >= 600) f.marks.add("bold");
    if (w === "normal" || (Number(w) > 0 && Number(w) < 600))
      f.marks.delete("bold");
    if (st.fontStyle === "italic") f.marks.add("italic");
    const deco = `${st.textDecoration} ${st.textDecorationLine}`;
    if (deco.includes("underline")) f.marks.add("underline");
    if (deco.includes("line-through")) f.marks.add("strike");
    const c = colorName(st.color);
    if (st.color) f.color = c;
  }
  if (tag === "FONT") {
    const c = el.getAttribute("color");
    if (c) f.color = colorName(c);
  }
  if (tag === "A") {
    const href = el.getAttribute("href")?.trim();
    f.href = href && linkOk(href) ? href : undefined;
  }
  return f;
}

const sameLook = (a: RichSpan, b: RichSpan) =>
  a.href === b.href &&
  a.color === b.color &&
  (a.marks ?? []).join() === (b.marks ?? []).join();

function pushText(out: RichSpan[], text: string, f: Format) {
  if (!text) return;
  const span: RichSpan = { text };
  const marks = MARKS.filter((m) => f.marks.has(m));
  if (marks.length) span.marks = marks;
  if (f.color) span.color = f.color;
  if (f.href) span.href = f.href;
  const last = out[out.length - 1];
  if (last && sameLook(last, span)) last.text += text;
  else out.push(span);
}

/** Inline content of `node` into spans; block children are read as lines. */
function inline(node: Node, f: Format, out: RichSpan[]) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) {
      pushText(out, (child.textContent ?? "").replace(/[\s\u00a0]+/g, " "), f);
      continue;
    }
    if (child.nodeType !== 1) continue;
    const el = child as HTMLElement;
    if (SKIP.has(el.tagName)) continue;
    if (el.tagName === "BR") {
      pushText(out, "\n", { marks: new Set() });
      continue;
    }
    const isBlock = BLOCK.has(el.tagName);
    if (isBlock && out.length && !out[out.length - 1].text.endsWith("\n"))
      pushText(out, "\n", { marks: new Set() });
    inline(el, formatOf(el, f), out);
  }
}

/** Spans with collapsed spaces at line edges, no empty pieces. */
function tidy(spans: RichSpan[]): RichSpan[] {
  const out: RichSpan[] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    const text = s.text.replace(/ ?\n ?/g, "\n");
    if (last && last.text.endsWith(" ") && text.startsWith(" ")) {
      if (text.length > 1) out.push({ ...s, text: text.slice(1) });
      continue;
    }
    if (text) out.push({ ...s, text });
  }
  if (out.length) {
    out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, "") };
    const i = out.length - 1;
    out[i] = { ...out[i], text: out[i].text.replace(/\s+$/, "") };
  }
  const merged: RichSpan[] = [];
  for (const s of out.filter((x) => x.text)) {
    const last = merged[merged.length - 1];
    if (last && sameLook(last, s)) last.text += s.text;
    else merged.push({ ...s });
  }
  return merged;
}

const alignOf = (el: HTMLElement): { align?: Align } => {
  const a = (
    el.style?.textAlign ||
    el.getAttribute("align") ||
    ""
  ).toLowerCase();
  return a === "center" || a === "right" ? { align: a } : {};
};

const hasBlockChild = (el: Element) =>
  Array.from(el.children).some(
    (c) => BLOCK.has(c.tagName) && !SKIP.has(c.tagName),
  );

function blocks(root: Element, doc: RichDoc, base: Format) {
  let loose: Node[] = [];
  const flush = () => {
    if (!loose.length) return;
    const frag = root.ownerDocument.createElement("div");
    for (const n of loose) frag.appendChild(n.cloneNode(true));
    const spans: RichSpan[] = [];
    inline(frag, base, spans);
    const t = tidy(spans);
    if (t.length) doc.push({ type: "paragraph", spans: t });
    loose = [];
  };
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType !== 1) {
      if (child.nodeType === 3) loose.push(child);
      continue;
    }
    const el = child as HTMLElement;
    const tag = el.tagName;
    if (SKIP.has(tag)) continue;
    if (!BLOCK.has(tag)) {
      loose.push(el);
      continue;
    }
    flush();
    const f = formatOf(el, base);
    const spansOf = (n: Element) => {
      const s: RichSpan[] = [];
      inline(n, f, s);
      return tidy(s);
    };
    if (tag === "HR") doc.push({ type: "rule" });
    else if (/^H[1-6]$/.test(tag)) {
      const spans = spansOf(el);
      if (spans.length)
        doc.push({
          type: "heading",
          level: tag === "H1" || tag === "H2" ? 2 : 3,
          ...alignOf(el),
          spans,
        });
    } else if (tag === "UL" || tag === "OL") {
      const items: RichSpan[][] = [];
      const collect = (list: Element) => {
        for (const li of Array.from(list.children)) {
          if (li.tagName === "UL" || li.tagName === "OL") {
            collect(li);
            continue;
          }
          const nested = Array.from(li.children).filter(
            (c) => c.tagName === "UL" || c.tagName === "OL",
          );
          const own = li.cloneNode(true) as Element;
          for (const n of Array.from(own.children))
            if (n.tagName === "UL" || n.tagName === "OL") n.remove();
          const s = spansOf(own);
          if (s.length) items.push(s);
          nested.forEach(collect);
        }
      };
      collect(el);
      if (items.length)
        doc.push({ type: "list", ordered: tag === "OL", items });
    } else if (tag === "BLOCKQUOTE") {
      const spans = spansOf(el);
      if (spans.length) doc.push({ type: "quote", spans });
    } else if (hasBlockChild(el) && tag !== "LI" && tag !== "P") {
      blocks(el, doc, f);
    } else {
      // An empty line the writer left on purpose stays as space.
      doc.push({ type: "paragraph", ...alignOf(el), spans: spansOf(el) });
    }
  }
  flush();
}

/** The document in an element (the editor's surface, or parsed pasted HTML). */
export function domToDoc(root: Element): RichDoc {
  const doc: RichDoc = [];
  blocks(root, doc, { marks: new Set() });
  const empty = (i: number) => {
    const n = doc[i];
    return n?.type === "paragraph" && !n.spans.length;
  };
  while (doc.length && empty(0)) doc.shift();
  while (doc.length && empty(doc.length - 1)) doc.pop();
  // Two blank lines in a row are one.
  return doc.filter((n, i) => !(empty(i) && empty(i - 1)));
}

/** Pasted HTML, read through the same filter (never inserted as is). */
export function htmlToDoc(html: string): RichDoc {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  return domToDoc(parsed.body);
}
