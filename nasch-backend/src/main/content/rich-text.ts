import { hrefProblem } from './links';

/**
 * Rich text (D-76): what the console's editor writes for posts, pages and the
 * welcome pop-up. A document is typed JSON, never HTML: paragraphs, headings,
 * lists, quotes and rules, holding runs of text that may be bold, italic,
 * underlined, struck through, coloured from the brand palette or linked. The
 * storefront renders each run as a React element, so text can never become
 * markup. Everything here is checked and normalised again on every save.
 */

export const MARKS = ['bold', 'italic', 'underline', 'strike'] as const;
export type Mark = (typeof MARKS)[number];

/** Brand colours only (site.config.ts on the storefront). */
export const TEXT_COLORS = ['burgundy', 'caramel', 'gold', 'sage'] as const;
export type TextColor = (typeof TEXT_COLORS)[number];

export type Align = 'center' | 'right';

// A type, not an interface: it must fit Prisma's JSON input type.
export type RichSpan = {
  text: string;
  marks?: Mark[];
  color?: TextColor;
  href?: string;
};

export type RichNode =
  | { type: 'paragraph'; align?: Align; spans: RichSpan[] }
  | { type: 'heading'; level: 2 | 3; align?: Align; spans: RichSpan[] }
  | { type: 'list'; ordered: boolean; items: RichSpan[][] }
  | { type: 'quote'; spans: RichSpan[] }
  | { type: 'rule' };

export type RichDoc = RichNode[];

export const RICH_MAX_NODES = 200;
export const RICH_MAX_ITEMS = 50;
export const RICH_MAX_SPANS = 200;

// Control characters other than the line break.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f]/g;

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

const sameFormat = (a: RichSpan, b: RichSpan) =>
  a.href === b.href &&
  a.color === b.color &&
  (a.marks ?? []).join() === (b.marks ?? []).join();

type Spans = { spans: RichSpan[]; chars: number } | { problem: string };

/** One run of spans: unknown fields dropped, neighbours with the same look merged. */
function cleanSpans(raw: unknown, where: string): Spans {
  if (!Array.isArray(raw)) return { problem: `${where} has no text` };
  if (raw.length > RICH_MAX_SPANS)
    return { problem: `${where} has too many pieces of formatting` };
  const out: RichSpan[] = [];
  let chars = 0;
  for (const s of raw) {
    if (!isObj(s) || typeof s.text !== 'string')
      return { problem: `${where} has a piece that is not text` };
    const text = s.text.replace(/\r\n?/g, '\n').replace(CONTROL, '');
    if (!text) continue;
    const span: RichSpan = { text };
    if (Array.isArray(s.marks)) {
      const marks = MARKS.filter((m) => (s.marks as unknown[]).includes(m));
      if (marks.length) span.marks = marks;
    }
    if (
      typeof s.color === 'string' &&
      (TEXT_COLORS as readonly string[]).includes(s.color)
    )
      span.color = s.color as TextColor;
    if (s.href !== undefined && s.href !== null && s.href !== '') {
      const href = typeof s.href === 'string' ? s.href.trim() : '';
      const p = href ? hrefProblem(href) : 'A link needs an address';
      if (p) return { problem: `${where}: ${p}` };
      span.href = href;
    }
    chars += text.length;
    const last = out[out.length - 1];
    if (last && sameFormat(last, span)) last.text += text;
    else out.push(span);
  }
  // Spaces at the edges of a block are not content.
  if (out.length) {
    out[0].text = out[0].text.replace(/^\s+/, '');
    const end = out[out.length - 1];
    end.text = end.text.replace(/\s+$/, '');
  }
  const spans = out.filter((s) => s.text.length > 0);
  return { spans, chars };
}

const align = (v: unknown): { align?: Align } =>
  v === 'center' || v === 'right' ? { align: v } : {};

/**
 * Checks and normalises a document. `maxChars` bounds the visible text.
 * Empty paragraphs between blocks are kept (writers use them for space);
 * those at the start and end are dropped.
 */
export function cleanRichDoc(
  raw: unknown,
  maxChars: number,
): { doc: RichDoc } | { problem: string } {
  if (!Array.isArray(raw)) return { problem: 'The text is not a document' };
  if (raw.length > RICH_MAX_NODES)
    return { problem: `The text has more than ${RICH_MAX_NODES} blocks` };
  const doc: RichDoc = [];
  let chars = 0;
  for (const [i, n] of raw.entries()) {
    const at = `Text block ${i + 1}`;
    if (!isObj(n)) return { problem: `${at} is not a block` };
    switch (n.type) {
      case 'paragraph':
      case 'quote':
      case 'heading': {
        const r = cleanSpans(n.spans, at);
        if ('problem' in r) return r;
        chars += r.chars;
        if (n.type === 'quote') {
          if (r.spans.length) doc.push({ type: 'quote', spans: r.spans });
        } else if (n.type === 'heading') {
          if (r.spans.length)
            doc.push({
              type: 'heading',
              level: n.level === 3 ? 3 : 2,
              ...align(n.align),
              spans: r.spans,
            });
        } else
          doc.push({ type: 'paragraph', ...align(n.align), spans: r.spans });
        break;
      }
      case 'list': {
        if (!Array.isArray(n.items))
          return { problem: `${at}: a list needs items` };
        if (n.items.length > RICH_MAX_ITEMS)
          return {
            problem: `${at}: a list holds at most ${RICH_MAX_ITEMS} items`,
          };
        const items: RichSpan[][] = [];
        for (const item of n.items) {
          const r = cleanSpans(item, at);
          if ('problem' in r) return r;
          chars += r.chars;
          if (r.spans.length) items.push(r.spans);
        }
        if (items.length)
          doc.push({ type: 'list', ordered: n.ordered === true, items });
        break;
      }
      case 'rule':
        doc.push({ type: 'rule' });
        break;
      default:
        return { problem: `${at}: unknown kind of block` };
    }
  }
  if (chars > maxChars)
    return {
      problem: `The text is ${chars} characters; keep it to ${maxChars}`,
    };
  const empty = (n: RichNode) => n.type === 'paragraph' && !n.spans.length;
  while (doc.length && empty(doc[0])) doc.shift();
  while (doc.length && empty(doc[doc.length - 1])) doc.pop();
  return { doc };
}

/** The words of a document, for previews and "is there anything here". */
export function richPlainText(doc: RichDoc): string {
  const line = (spans: RichSpan[]) => spans.map((s) => s.text).join('');
  return doc
    .map((n) =>
      n.type === 'rule'
        ? ''
        : n.type === 'list'
          ? n.items.map(line).join('\n')
          : line(n.spans),
    )
    .filter(Boolean)
    .join('\n');
}
