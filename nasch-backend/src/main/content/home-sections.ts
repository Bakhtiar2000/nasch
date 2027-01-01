/**
 * The homepage's sections (D-81). A section is a type and its settings. Each
 * type lists its fields here, once: the console builds its form from this
 * list (GET admin/home-sections/types) and the API checks every save against
 * it. Settings hold plain text, fixed choices, whole numbers, pictures from
 * our own media bucket, safe links and rich-text documents: never HTML.
 *
 * Blank words are not stored; the storefront shows its own standard words
 * instead (lib/messages). Choices, numbers and switches always come back
 * filled with their default.
 */
import { hrefProblem } from './links';
import { cleanRichDoc } from './rich-text';

interface Base {
  key: string;
  label: string;
  help?: string;
  /** Console only: show the field while another field holds one of these values. */
  when?: { key: string; is: string[] };
}
export type Field = Base &
  (
    | { kind: 'text'; max: number; required?: boolean }
    | { kind: 'textarea'; max: number; required?: boolean }
    | { kind: 'image'; required?: boolean }
    | { kind: 'href'; required?: boolean }
    | { kind: 'collection'; required?: boolean }
    | {
        kind: 'select';
        options: { value: string; label: string }[];
        default: string;
      }
    | { kind: 'number'; min: number; max: number; default: number }
    | { kind: 'toggle'; default: boolean }
    | { kind: 'rich'; max: number }
    | {
        kind: 'list';
        of: Field[];
        max: number;
        /** What one row is called: "Tile 2: …". */
        itemLabel: string;
      }
  );

export interface SectionType {
  label: string;
  /** For the console's "Add a section" list. */
  group: string;
  description: string;
  /** At most one on the page (the hero holds the page's only h1). */
  single?: boolean;
  fields: Field[];
}

// ── shared fields ──────────────────────────────────────────────────────────

const eyebrow: Field = {
  key: 'eyebrow',
  label: 'Small line above the title',
  kind: 'text',
  max: 60,
};
const title = (required = false): Field => ({
  key: 'title',
  label: 'Title',
  kind: 'text',
  max: 120,
  required,
});
const accent: Field = {
  key: 'accent',
  label: 'Second line of the title, in italics',
  kind: 'text',
  max: 80,
};
const link = (n = ''): Field[] => [
  {
    key: `link${n}Label`,
    label: n ? 'Second link: words' : 'Link: words',
    kind: 'text',
    max: 40,
  },
  {
    key: `link${n}Href`,
    label: n ? 'Second link: address' : 'Link: address',
    kind: 'href',
    help: 'A page of the shop ("/shop") or a full https address.',
  },
];
const choice = (
  key: string,
  label: string,
  options: [string, string][],
  def: string,
  extra: Partial<Base> = {},
): Field => ({
  key,
  label,
  kind: 'select',
  options: options.map(([value, l]) => ({ value, label: l })),
  default: def,
  ...extra,
});
const TONES: [string, string][] = [
  ['ivory', 'Ivory'],
  ['cream', 'Cream'],
  ['biscuit', 'Biscuit'],
  ['burgundy', 'Burgundy'],
  ['cocoa', 'Cocoa'],
];
const tone = (def: string, extra: Partial<Base> = {}) =>
  choice('tone', 'Colour', TONES, def, extra);
const HEIGHTS: [string, string][] = [
  ['tall', 'Tall'],
  ['medium', 'Medium'],
  ['short', 'Short'],
];

/** The pictures shown for one tile, story or banner. */
const image: Field = {
  key: 'image',
  label: 'Picture',
  kind: 'image',
  help: 'Without one, a quiet chocolate-coloured placeholder shows.',
};

export const PRODUCT_SOURCES = [
  'featured',
  'BEST_SELLER',
  'NEW_ARRIVAL',
  'LIMITED_EDITION',
  'GIFT_PICK',
  'newest',
  'collection',
] as const;

export const FEATURE_ICONS = [
  'gift',
  'heart',
  'leaf',
  'sparkles',
  'star',
  'truck',
  'shield',
  'clock',
  'hand',
  'cake',
] as const;

// ── the types ──────────────────────────────────────────────────────────────

export const HOME_SECTION_TYPES = {
  hero: {
    label: 'Hero banner',
    group: 'Top of the page',
    single: true,
    description:
      'The big banner at the top. Its words and pictures come from the hero banners (Banners, below); here you choose its design.',
    fields: [
      choice(
        'layout',
        'Design',
        [
          ['classic', 'Cocoa with Coco (a picture is optional)'],
          ['full', 'Full picture, words on the left'],
          ['fixed', 'Fixed picture: it stays still while the page scrolls'],
          ['splitRight', 'Words on the left, picture on the right'],
          ['splitLeft', 'Picture on the left, words on the right'],
          ['centered', 'Words centred over the picture'],
          ['slider', 'Slider: every live hero banner in turn'],
        ],
        'classic',
      ),
      choice('height', 'Height', HEIGHTS, 'tall'),
      {
        key: 'interval',
        label: 'Seconds per slide',
        kind: 'number',
        min: 3,
        max: 15,
        default: 6,
        when: { key: 'layout', is: ['slider'] },
      },
      tone('burgundy', {
        label: 'Colour behind the words',
        when: { key: 'layout', is: ['splitRight', 'splitLeft'] },
      }),
      {
        key: 'showMascot',
        // Coco guides the whole home page from the header (D-107, D-112).
        label: 'Show Coco guiding the home page',
        kind: 'toggle',
        default: true,
      },
      {
        key: 'showCustomOrder',
        label: 'Show the custom-order button',
        kind: 'toggle',
        default: true,
      },
    ],
  },
  ribbon: {
    label: 'Ribbon of words',
    group: 'Top of the page',
    description:
      'A strip of short phrases, drifting by or standing still. Blank: the shop’s tagline.',
    fields: [
      {
        key: 'items',
        label: 'Phrases',
        kind: 'list',
        max: 6,
        itemLabel: 'Phrase',
        of: [
          {
            key: 'text',
            label: 'Phrase',
            kind: 'text',
            max: 40,
            required: true,
          },
        ],
      },
      choice(
        'style',
        'Movement',
        [
          ['marquee', 'Drifting'],
          ['static', 'Still, spread across'],
        ],
        'marquee',
      ),
      choice(
        'tone',
        'Colour',
        [
          ['none', 'Page colour'],
          ['cocoa', 'Cocoa'],
          ['burgundy', 'Burgundy'],
        ],
        'none',
      ),
    ],
  },
  products: {
    label: 'Product shelf',
    group: 'Products',
    description:
      'A row of products: the featured ones, one label (best sellers, new arrivals…), the newest, or one collection. Hidden while it has none.',
    fields: [
      choice(
        'source',
        'Which products',
        [
          ['featured', 'Featured products'],
          ['BEST_SELLER', 'Labelled “Best seller”'],
          ['NEW_ARRIVAL', 'Labelled “New arrival”'],
          ['LIMITED_EDITION', 'Labelled “Limited edition”'],
          ['GIFT_PICK', 'Labelled “Gift pick”'],
          ['newest', 'The newest products'],
          ['collection', 'One collection'],
        ],
        'featured',
      ),
      {
        key: 'collection',
        label: 'Collection',
        kind: 'collection',
        when: { key: 'source', is: ['collection'] },
      },
      eyebrow,
      title(),
      {
        key: 'count',
        label: 'How many products',
        kind: 'number',
        min: 2,
        max: 12,
        default: 8,
      },
      choice(
        'layout',
        'Arrangement',
        [
          ['grid', 'Grid'],
          ['carousel', 'One row that scrolls sideways'],
        ],
        'grid',
      ),
      {
        key: 'linkLabel',
        label: 'Words of the “see all” link',
        kind: 'text',
        max: 40,
      },
    ],
  },
  collections: {
    label: 'Collections',
    group: 'Products',
    description: 'The shop’s collections as picture cards.',
    fields: [
      eyebrow,
      title(),
      {
        key: 'count',
        label: 'How many collections',
        kind: 'number',
        min: 2,
        max: 9,
        default: 6,
      },
      choice(
        'layout',
        'Arrangement',
        [
          ['carousel', 'One row that scrolls sideways'],
          ['grid', 'Grid'],
        ],
        'carousel',
      ),
    ],
  },
  categories: {
    label: 'Shop by category',
    group: 'Products',
    description:
      'The categories as picture cards. Not shown while the shop has a single category.',
    fields: [eyebrow, title()],
  },
  promos: {
    label: 'Offer banners',
    group: 'Products',
    description:
      'The live offer banners (Banners, below), as cards or as tall picture tiles.',
    fields: [
      eyebrow,
      title(),
      choice(
        'layout',
        'Design',
        [
          ['cards', 'Cards: picture above the words'],
          ['tiles', 'Picture tiles: words over the picture'],
        ],
        'cards',
      ),
    ],
  },
  split: {
    label: 'Picture and words',
    group: 'Story and pictures',
    description:
      'A picture beside a block of words, with up to two links: a season’s special, a gift idea, the story of a box.',
    fields: [
      image,
      choice(
        'imageSide',
        'Picture on the',
        [
          ['left', 'Left'],
          ['right', 'Right'],
        ],
        'left',
      ),
      tone('cream'),
      eyebrow,
      title(true),
      accent,
      { key: 'text', label: 'Words', kind: 'textarea', max: 600 },
      ...link(),
      ...link('2'),
    ],
  },
  story: {
    label: 'Our story',
    group: 'Story and pictures',
    description:
      'A centred story with up to three highlights (a number and a line each).',
    fields: [
      tone('cream'),
      eyebrow,
      title(true),
      accent,
      { key: 'text', label: 'Words', kind: 'textarea', max: 1500 },
      {
        key: 'stats',
        label: 'Highlights',
        kind: 'list',
        max: 3,
        itemLabel: 'Highlight',
        of: [
          {
            key: 'value',
            label: 'Number or short word',
            kind: 'text',
            max: 16,
            required: true,
          },
          {
            key: 'label',
            label: 'What it counts',
            kind: 'text',
            max: 40,
            required: true,
          },
          { key: 'text', label: 'One more line', kind: 'text', max: 160 },
        ],
      },
      ...link(),
    ],
  },
  tiles: {
    label: 'Picture tiles',
    group: 'Story and pictures',
    description:
      'Two to four large pictures, each with its words and a link laid over it.',
    fields: [
      eyebrow,
      title(),
      ...link(),
      choice(
        'shape',
        'Tile shape',
        [
          ['tall', 'Tall'],
          ['square', 'Square'],
          ['wide', 'Wide'],
        ],
        'tall',
      ),
      {
        key: 'tiles',
        label: 'Tiles',
        kind: 'list',
        max: 4,
        itemLabel: 'Tile',
        of: [
          image,
          { key: 'eyebrow', label: 'Small line', kind: 'text', max: 40 },
          {
            key: 'title',
            label: 'Title',
            kind: 'text',
            max: 80,
            required: true,
          },
          ...link(),
        ],
      },
    ],
  },
  imageBanner: {
    label: 'Wide picture banner',
    group: 'Story and pictures',
    description:
      'One picture across the page with words over it; it can stay still while the page scrolls.',
    fields: [
      image,
      eyebrow,
      title(true),
      { key: 'text', label: 'Words', kind: 'textarea', max: 400 },
      ...link(),
      choice(
        'align',
        'Words',
        [
          ['left', 'On the left'],
          ['center', 'Centred'],
        ],
        'left',
      ),
      choice('height', 'Height', HEIGHTS, 'medium'),
      {
        key: 'fixed',
        label: 'Picture stays still while the page scrolls',
        kind: 'toggle',
        default: false,
      },
    ],
  },
  features: {
    label: 'Reasons to choose us',
    group: 'Trust',
    description: 'Up to four short promises, each with an icon.',
    fields: [
      tone('ivory'),
      eyebrow,
      title(),
      {
        key: 'items',
        label: 'Promises',
        kind: 'list',
        max: 4,
        itemLabel: 'Promise',
        of: [
          choice(
            'icon',
            'Icon',
            [
              ['gift', 'Gift'],
              ['heart', 'Heart'],
              ['leaf', 'Leaf'],
              ['sparkles', 'Sparkles'],
              ['star', 'Star'],
              ['truck', 'Delivery van'],
              ['shield', 'Shield'],
              ['clock', 'Clock'],
              ['hand', 'Hand'],
              ['cake', 'Cake'],
            ],
            'gift',
          ),
          {
            key: 'title',
            label: 'Title',
            kind: 'text',
            max: 60,
            required: true,
          },
          { key: 'text', label: 'Words', kind: 'text', max: 200 },
        ],
      },
    ],
  },
  testimonials: {
    label: 'Kind words',
    group: 'Trust',
    description:
      'Quotes from real customers, with their permission. Hidden while there are none.',
    fields: [
      eyebrow,
      title(),
      {
        key: 'items',
        label: 'Quotes',
        kind: 'list',
        max: 6,
        itemLabel: 'Quote',
        of: [
          {
            key: 'quote',
            label: 'Quote',
            kind: 'textarea',
            max: 400,
            required: true,
          },
          { key: 'name', label: 'Name', kind: 'text', max: 60, required: true },
          {
            key: 'detail',
            label: 'Where from, or what they bought',
            kind: 'text',
            max: 60,
          },
        ],
      },
    ],
  },
  faq: {
    label: 'Questions and answers',
    group: 'Trust',
    description: 'Common questions, opened one at a time.',
    fields: [
      eyebrow,
      title(),
      {
        key: 'items',
        label: 'Questions',
        kind: 'list',
        max: 12,
        itemLabel: 'Question',
        of: [
          {
            key: 'question',
            label: 'Question',
            kind: 'text',
            max: 200,
            required: true,
          },
          {
            key: 'answer',
            label: 'Answer',
            kind: 'textarea',
            max: 1000,
            required: true,
          },
        ],
      },
    ],
  },
  text: {
    label: 'Text block',
    group: 'Story and pictures',
    description:
      'Formatted words of your own: a note, an announcement, a welcome.',
    fields: [
      eyebrow,
      title(),
      { key: 'body', label: 'Words', kind: 'rich', max: 5000 },
      choice(
        'align',
        'Alignment',
        [
          ['center', 'Centred'],
          ['left', 'Left'],
        ],
        'center',
      ),
      ...link(),
    ],
  },
  gallery: {
    label: 'Picture strip',
    group: 'Story and pictures',
    description:
      'A row of up to eight pictures, such as recent posts from your social pages.',
    fields: [
      eyebrow,
      title(),
      ...link(),
      {
        key: 'images',
        label: 'Pictures',
        kind: 'list',
        max: 8,
        itemLabel: 'Picture',
        of: [
          { ...image, required: true, help: undefined },
          {
            key: 'alt',
            label: 'What the picture shows',
            kind: 'text',
            max: 120,
            required: true,
          },
          { key: 'linkHref', label: 'Opens (optional)', kind: 'href' },
        ],
      },
    ],
  },
  posts: {
    label: 'From the journal',
    group: 'Stay in touch',
    description: 'The newest journal posts.',
    fields: [
      eyebrow,
      title(),
      {
        key: 'count',
        label: 'How many posts',
        kind: 'number',
        min: 2,
        max: 6,
        default: 3,
      },
    ],
  },
  newsletter: {
    label: 'Newsletter sign-up',
    group: 'Stay in touch',
    description: 'An email sign-up box.',
    fields: [
      // Light colours only: the form's field and button are drawn for them.
      choice('tone', 'Colour', TONES.slice(0, 3), 'biscuit'),
      eyebrow,
      title(),
      { key: 'text', label: 'Words', kind: 'text', max: 200 },
    ],
  },
} satisfies Record<string, SectionType>;

export type HomeSectionType = keyof typeof HOME_SECTION_TYPES;
export const HOME_SECTION_KEYS = Object.keys(
  HOME_SECTION_TYPES,
) as HomeSectionType[];
export const isSectionType = (t: string): t is HomeSectionType =>
  Object.hasOwn(HOME_SECTION_TYPES, t);

/** Sections on one homepage, all types together. */
export const MAX_HOME_SECTIONS = 40;

export type Settings = Record<string, unknown>;
type Clean = { settings: Settings } | { problem: string };

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const blank = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && !v.trim());

function cleanFields(
  fields: Field[],
  raw: unknown,
  ownMedia: (url: string) => boolean,
  at: string,
): Clean {
  if (raw !== undefined && raw !== null && typeof raw !== 'object')
    return { problem: `${at}settings must be an object` };
  if (Array.isArray(raw)) return { problem: `${at}settings must be an object` };
  const o = (raw ?? {}) as Settings;
  const out: Settings = {};
  for (const f of fields) {
    const v = o[f.key];
    const name = `${at}${f.label}`;
    switch (f.kind) {
      case 'text':
      case 'textarea':
      case 'image':
      case 'href':
      case 'collection': {
        if (blank(v)) {
          if (f.required) return { problem: `${name}: fill this in` };
          break;
        }
        if (typeof v !== 'string') return { problem: `${name}: must be text` };
        let s = v.trim();
        if (f.kind === 'text') s = s.replace(/\s+/g, ' ');
        if (f.kind === 'textarea')
          s = s.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
        const max =
          f.kind === 'text' || f.kind === 'textarea'
            ? f.max
            : f.kind === 'collection'
              ? 120
              : 1000;
        if (s.length > max)
          return { problem: `${name}: at most ${max} characters` };
        if (f.kind === 'image' && !ownMedia(s))
          return { problem: `${name}: upload the picture here first` };
        if (f.kind === 'href') {
          const p = hrefProblem(s);
          if (p) return { problem: `${name}: ${p}` };
        }
        if (f.kind === 'collection' && !SLUG.test(s))
          return { problem: `${name}: choose a collection` };
        out[f.key] = s;
        break;
      }
      case 'select':
        if (blank(v)) out[f.key] = f.default;
        else if (f.options.some((x) => x.value === v)) out[f.key] = v;
        else return { problem: `${name}: not one of the choices` };
        break;
      case 'number':
        if (v === undefined || v === null || v === '') out[f.key] = f.default;
        else if (Number.isInteger(v) && +v >= f.min && +v <= f.max)
          out[f.key] = v;
        else
          return {
            problem: `${name}: a whole number from ${f.min} to ${f.max}`,
          };
        break;
      case 'toggle':
        if (v === undefined || v === null) out[f.key] = f.default;
        else if (typeof v === 'boolean') out[f.key] = v;
        else return { problem: `${name}: must be on or off` };
        break;
      case 'rich': {
        if (v === undefined || v === null) break;
        const r = cleanRichDoc(v, f.max);
        if ('problem' in r) return { problem: `${name}: ${r.problem}` };
        if (r.doc.length) out[f.key] = r.doc;
        break;
      }
      case 'list': {
        if (v === undefined || v === null) {
          out[f.key] = [];
          break;
        }
        if (!Array.isArray(v)) return { problem: `${name}: must be a list` };
        if (v.length > f.max) return { problem: `${name}: at most ${f.max}` };
        const items: Settings[] = [];
        for (const [i, item] of v.entries()) {
          const c = cleanFields(
            f.of,
            item,
            ownMedia,
            `${at}${f.itemLabel} ${i + 1}: `,
          );
          if ('problem' in c) return c;
          items.push(c.settings);
        }
        out[f.key] = items;
        break;
      }
    }
  }
  // A link needs both its words and its address.
  for (const f of fields) {
    const m = /^(link\d*)Label$/.exec(f.key);
    const href = m && fields.find((g) => g.key === `${m[1]}Href`);
    if (!m || !href) continue;
    const hasLabel = out[f.key] !== undefined;
    const hasHref = out[href.key] !== undefined;
    if (hasLabel && !hasHref)
      return { problem: `${at}${href.label}: add the address for the link` };
    if (hasHref && !hasLabel)
      return { problem: `${at}${f.label}: add the words for the link` };
  }
  return { settings: out };
}

/**
 * Checks and cleans one section's settings against its type: unknown keys
 * are dropped, words trimmed, defaults filled. The first problem names the
 * field as the console labels it.
 */
export function cleanSettings(
  type: string,
  raw: unknown,
  ownMedia: (url: string) => boolean,
): Clean {
  if (!isSectionType(type)) return { problem: `Unknown section "${type}"` };
  const def: SectionType = HOME_SECTION_TYPES[type];
  const c = cleanFields(def.fields, raw, ownMedia, '');
  if ('problem' in c) return c;
  if (
    type === 'products' &&
    c.settings.source === 'collection' &&
    !c.settings.collection
  )
    return { problem: 'Collection: choose which collection to show' };
  return c;
}

/** The types as the console needs them, in the order they are listed here. */
export const sectionTypeList = () =>
  HOME_SECTION_KEYS.map((type) => ({
    type,
    ...(HOME_SECTION_TYPES[type] as SectionType),
  }));

/** A new order must name every section exactly once. */
export function orderProblem(ids: string[], existing: string[]): string | null {
  const known = new Set(existing);
  const seen = new Set<string>();
  for (const id of ids) {
    if (!known.has(id)) return 'A section in the list no longer exists';
    if (seen.has(id)) return 'A section appears twice';
    seen.add(id);
  }
  return seen.size === known.size
    ? null
    : 'Every section must be listed; reload and try again';
}
