/**
 * Content rules (M-45, D-51). A page is a list of typed blocks of plain text:
 * no HTML is stored or rendered, so there is nothing to sanitise and no way
 * for content to carry script, styles or tracking. Links are internal paths
 * or https addresses; images must come from our own media bucket.
 */

export const BLOCK_TYPES = [
  'heading',
  'paragraph',
  'list',
  'quote',
  'image',
  'link',
  'faq',
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export type Block =
  | { type: 'heading'; text: string; level: 2 | 3 }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[]; ordered: boolean }
  | { type: 'quote'; text: string; cite?: string }
  | { type: 'image'; url: string; alt: string; caption?: string }
  | { type: 'link'; label: string; href: string }
  | { type: 'faq'; question: string; answer: string };

export const MAX_BLOCKS = 100;

/** Storefront top-level routes and system paths a page may not take. */
export const RESERVED_SLUGS = new Set([
  'account',
  'admin',
  'api',
  'backend',
  'blog',
  'bn',
  'cart',
  'category',
  'checkout',
  'collection',
  'collections',
  'custom-orders',
  'en',
  'forgot-password',
  'invite',
  'login',
  'newsletter',
  'order',
  'product',
  'register',
  'reset-password',
  'robots.txt',
  'search',
  'shop',
  'sitemap.xml',
  'track',
]);

/**
 * A slug a page may not take: a storefront route, or the shared-link image
 * (`/opengraph-image-<hash>`, which the frontend proxy never routes).
 */
export const isReservedSlug = (slug: string) =>
  RESERVED_SLUGS.has(slug) || slug.startsWith('opengraph-image');

/** An internal path ("/shop", "/blog/x?y=1") or an https address; null if fine. */
export function hrefProblem(href: string): string | null {
  if (href.length > 500) return 'A link is too long';
  if (/^\/(?![/\\])[^\s\\]*$/.test(href)) return null;
  try {
    const u = new URL(href);
    if (u.protocol === 'https:' && !u.username && !u.password) return null;
  } catch {
    /* fall through */
  }
  return 'A link must be a path on this site (starting with /) or an https:// address';
}

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max
    ? v.trim()
    : null;
const opt = (v: unknown, max: number): string | undefined | null => {
  if (v === undefined || v === null || v === '') return undefined;
  return str(v, max);
};

/**
 * Checks and cleans one language's blocks: only known types and fields are
 * kept, text is trimmed. Returns the clean list or the first problem.
 */
export function cleanBlocks(
  raw: unknown,
  ownMedia: (url: string) => boolean,
): { blocks: Block[] } | { problem: string } {
  if (!Array.isArray(raw)) return { problem: 'Blocks must be a list' };
  if (raw.length > MAX_BLOCKS)
    return { problem: `A page holds at most ${MAX_BLOCKS} blocks` };
  const blocks: Block[] = [];
  for (const [i, b] of raw.entries()) {
    const at = `Block ${i + 1}`;
    if (!b || typeof b !== 'object') return { problem: `${at} is not a block` };
    const o = b as Record<string, unknown>;
    switch (o.type) {
      case 'heading': {
        const text = str(o.text, 200);
        if (!text)
          return { problem: `${at}: a heading needs 1–200 characters` };
        blocks.push({ type: 'heading', text, level: o.level === 3 ? 3 : 2 });
        break;
      }
      case 'paragraph': {
        const text = str(o.text, 5000);
        if (!text)
          return { problem: `${at}: a paragraph needs 1–5000 characters` };
        blocks.push({ type: 'paragraph', text });
        break;
      }
      case 'list': {
        const items = Array.isArray(o.items)
          ? o.items.map((x) => str(x, 500))
          : [];
        if (!items.length || items.length > 50 || items.some((x) => !x))
          return {
            problem: `${at}: a list needs 1–50 items of up to 500 characters`,
          };
        blocks.push({
          type: 'list',
          items: items as string[],
          ordered: o.ordered === true,
        });
        break;
      }
      case 'quote': {
        const text = str(o.text, 1000);
        const cite = opt(o.cite, 200);
        if (!text || cite === null)
          return { problem: `${at}: a quote needs 1–1000 characters` };
        blocks.push({ type: 'quote', text, ...(cite ? { cite } : {}) });
        break;
      }
      case 'image': {
        const url = str(o.url, 1000);
        const alt = str(o.alt, 200);
        const caption = opt(o.caption, 300);
        if (!url || !ownMedia(url))
          return { problem: `${at}: upload the image here first` };
        if (!alt)
          return {
            problem: `${at}: describe the image (alt text) for people who cannot see it`,
          };
        if (caption === null)
          return { problem: `${at}: a caption is at most 300 characters` };
        blocks.push({
          type: 'image',
          url,
          alt,
          ...(caption ? { caption } : {}),
        });
        break;
      }
      case 'link': {
        const label = str(o.label, 100);
        const href = str(o.href, 500);
        if (!label || !href)
          return { problem: `${at}: a link needs a label and an address` };
        const p = hrefProblem(href);
        if (p) return { problem: `${at}: ${p}` };
        blocks.push({ type: 'link', label, href });
        break;
      }
      case 'faq': {
        const question = str(o.question, 300);
        const answer = str(o.answer, 3000);
        if (!question || !answer)
          return {
            problem: `${at}: a question and its answer are both needed`,
          };
        blocks.push({ type: 'faq', question, answer });
        break;
      }
      default:
        return { problem: `${at}: unknown block type` };
    }
  }
  return { blocks };
}

export type ContentState = 'DRAFT' | 'SCHEDULED' | 'LIVE';

export function contentState(
  row: { status: 'DRAFT' | 'PUBLISHED'; publishAt: Date | null },
  now: Date,
): ContentState {
  if (row.status === 'DRAFT' || !row.publishAt) return 'DRAFT';
  return row.publishAt > now ? 'SCHEDULED' : 'LIVE';
}

export type BannerState = 'OFF' | 'SCHEDULED' | 'LIVE' | 'ENDED';

export function bannerState(
  b: { isActive: boolean; startsAt: Date | null; endsAt: Date | null },
  now: Date,
): BannerState {
  if (!b.isActive) return 'OFF';
  if (b.endsAt && b.endsAt <= now) return 'ENDED';
  if (b.startsAt && b.startsAt > now) return 'SCHEDULED';
  return 'LIVE';
}

/** The homepage's sections; the migration inserts one row for each. */
export const HOME_SECTIONS = [
  'hero',
  'promos',
  'categories',
  'featured',
  'collections',
  'posts',
  'newsletter',
] as const;

/** A new order must name every section exactly once. */
export function sectionsProblem(keys: string[]): string | null {
  const known = new Set<string>(HOME_SECTIONS);
  const seen = new Set<string>();
  for (const k of keys) {
    if (!known.has(k)) return `Unknown section "${k}"`;
    if (seen.has(k)) return `Section "${k}" appears twice`;
    seen.add(k);
  }
  return seen.size === known.size ? null : 'Every section must be listed';
}

/**
 * A redirect's source as stored: decoded, lower case, no language prefix, no
 * trailing slash, no query. Null when it is not a path.
 */
export function normalizePath(path: string): string | null {
  let p = path.trim();
  try {
    p = decodeURIComponent(p);
  } catch {
    return null;
  }
  if (!p.startsWith('/') || p.startsWith('//') || /[\s?#\\]/.test(p))
    return null;
  p = p.toLowerCase().replace(/^\/(en|bn)(?=\/|$)/, '') || '/';
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p.length <= 300 ? p : null;
}

/** Where a redirect may point, and that it does not start a chain or a loop. */
export function redirectProblem(
  from: string,
  to: string,
  existing: { fromPath: string; toPath: string }[],
): string | null {
  if (from === '/') return 'The home page cannot be redirected';
  const p = hrefProblem(to);
  if (p) return p;
  const target = to.startsWith('/') ? normalizePath(to) : to;
  if (target === from) return 'A redirect cannot point to itself';
  if (existing.some((r) => r.fromPath === target))
    return 'That address is itself redirected; point to its final address instead';
  if (
    existing.some((r) => r.toPath === from || normalizePath(r.toPath) === from)
  )
    return 'Another redirect points here; change that one to the new address instead';
  return null;
}

/** Links per menu; the header strip scrolls, but a long menu helps nobody. */
export const MAX_MENU_ITEMS = 12;
export const MENU_LABEL_MAX = 40;

export interface MenuLink {
  labelBn: string;
  labelEn: string;
  href: string;
}

/**
 * Checks and cleans one menu (D-58). Labels are trimmed; an internal link
 * loses any language prefix (the storefront adds the reader's own), so
 * "/en/shop" and "/shop" are the same link. Returns the clean list or the
 * first problem, naming the row as staff count it (from 1).
 */
export function cleanMenu(
  items: { labelBn: string; labelEn: string; href: string }[],
): { items: MenuLink[] } | { problem: string } {
  if (items.length > MAX_MENU_ITEMS)
    return { problem: `A menu holds at most ${MAX_MENU_ITEMS} links` };
  const out: MenuLink[] = [];
  const seen = new Set<string>();
  for (const [i, it] of items.entries()) {
    const n = i + 1;
    const labelBn = str(it.labelBn, MENU_LABEL_MAX);
    const labelEn = str(it.labelEn, MENU_LABEL_MAX);
    if (!labelBn || !labelEn)
      return {
        problem: `Link ${n}: give it a label in both languages (up to ${MENU_LABEL_MAX} characters)`,
      };
    let href = typeof it.href === 'string' ? it.href.trim() : '';
    const p = hrefProblem(href);
    if (p) return { problem: `Link ${n}: ${p}` };
    if (href.startsWith('/'))
      href = href.replace(/^\/(en|bn)(?=[/?#]|$)/i, '') || '/';
    const key = href.startsWith('/') ? href.toLowerCase() : href;
    if (seen.has(key))
      return { problem: `Link ${n}: ${href} is already in this menu` };
    seen.add(key);
    out.push({ labelBn, labelEn, href });
  }
  return { items: out };
}
