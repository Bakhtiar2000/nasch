import {
  cleanSettings,
  HOME_SECTION_KEYS,
  HOME_SECTION_TYPES,
  orderProblem,
  sectionTypeList,
  type Field,
} from './home-sections';

const own = (u: string) => u.startsWith('https://media.nasch.test/');
const IMG = 'https://media.nasch.test/a.webp';
const clean = (type: string, raw: unknown) => cleanSettings(type, raw, own);

describe('homepage section types (D-81)', () => {
  it('fills choices, numbers and switches with their defaults', () => {
    expect(clean('hero', {})).toEqual({
      settings: {
        layout: 'classic',
        height: 'tall',
        interval: 6,
        tone: 'burgundy',
        showMascot: true,
        showCustomOrder: true,
      },
    });
    expect(clean('products', undefined)).toEqual({
      settings: { source: 'featured', count: 8, layout: 'grid' },
    });
  });

  it('keeps known fields only, trims words and leaves blanks out', () => {
    const r = clean('split', {
      title: '  Make the season  sweeter ',
      accent: '',
      text: 'Line one\r\n\r\n\r\n\r\nLine two',
      image: IMG,
      script: '<b>x</b>',
      linkLabel: 'Shop the box',
      linkHref: '/collection/festive',
    });
    expect(r).toEqual({
      settings: {
        image: IMG,
        imageSide: 'left',
        tone: 'cream',
        title: 'Make the season sweeter',
        text: 'Line one\n\nLine two',
        linkLabel: 'Shop the box',
        linkHref: '/collection/festive',
      },
    });
  });

  it('names the field when something is wrong', () => {
    expect(clean('split', {})).toEqual({ problem: 'Title: fill this in' });
    expect(clean('hero', { layout: 'video' })).toEqual({
      problem: 'Design: not one of the choices',
    });
    expect(clean('products', { count: 40 })).toEqual({
      problem: 'How many products: a whole number from 2 to 12',
    });
    expect(clean('products', { count: 4.5 })).toMatchObject({
      problem: expect.stringMatching(/whole number/),
    });
    expect(clean('hero', { showMascot: 'yes' })).toEqual({
      problem: 'Show Chunk guiding the home page: must be on or off',
    });
    expect(clean('split', { title: 'x'.repeat(121) })).toEqual({
      problem: 'Title: at most 120 characters',
    });
    expect(
      clean('split', { title: 'x', image: 'https://evil.test/a.png' }),
    ).toEqual({ problem: 'Picture: upload the picture here first' });
    expect(clean('banner', {})).toEqual({
      problem: 'Unknown section "banner"',
    });
    expect(clean('hero', [])).toEqual({
      problem: 'settings must be an object',
    });
  });

  it('wants both halves of a link, and only safe addresses', () => {
    expect(clean('split', { title: 'x', linkLabel: 'Shop' })).toEqual({
      problem: 'Link: address: add the address for the link',
    });
    expect(clean('split', { title: 'x', link2Href: '/shop' })).toEqual({
      problem: 'Second link: words: add the words for the link',
    });
    expect(
      clean('split', {
        title: 'x',
        linkLabel: 'Go',
        linkHref: 'javascript:alert(1)',
      }),
    ).toMatchObject({ problem: expect.stringMatching(/^Link: address: /) });
  });

  it('checks every row of a list and names the row', () => {
    const tiles = (t: unknown[]) => clean('tiles', { tiles: t });
    expect(
      tiles([
        { title: 'Gifts', image: IMG, linkLabel: 'Explore', linkHref: '/shop' },
      ]),
    ).toEqual({
      settings: {
        shape: 'tall',
        tiles: [
          {
            image: IMG,
            title: 'Gifts',
            linkLabel: 'Explore',
            linkHref: '/shop',
          },
        ],
      },
    });
    expect(tiles([{ title: 'a' }, { eyebrow: 'b' }])).toEqual({
      problem: 'Tile 2: Title: fill this in',
    });
    expect(tiles([{ title: 'a', linkLabel: 'Go' }])).toEqual({
      problem: 'Tile 1: Link: address: add the address for the link',
    });
    expect(tiles(Array.from({ length: 5 }, () => ({ title: 'a' })))).toEqual({
      problem: 'Tiles: at most 4',
    });
    expect(clean('tiles', { tiles: 'many' })).toEqual({
      problem: 'Tiles: must be a list',
    });
  });

  it('needs a collection for a collection shelf', () => {
    expect(clean('products', { source: 'collection' })).toEqual({
      problem: 'Collection: choose which collection to show',
    });
    expect(
      clean('products', { source: 'collection', collection: 'Eid Gifts' }),
    ).toEqual({ problem: 'Collection: choose a collection' });
    expect(
      clean('products', { source: 'collection', collection: 'eid-gifts' }),
    ).toMatchObject({ settings: { collection: 'eid-gifts' } });
  });

  it('cleans a text block as rich text, never HTML', () => {
    const r = clean('text', {
      body: [
        {
          type: 'paragraph',
          spans: [{ text: 'Hello', marks: ['bold'], onclick: 'x' }],
          style: 'color:red',
        },
      ],
    });
    expect(r).toEqual({
      settings: {
        align: 'center',
        body: [
          { type: 'paragraph', spans: [{ text: 'Hello', marks: ['bold'] }] },
        ],
      },
    });
    expect(JSON.stringify(r)).not.toMatch(/onclick|style/);
  });

  it('describes every field the console has to draw', () => {
    const kinds = new Set<string>();
    const walk = (fs: Field[]) =>
      fs.forEach((f) => {
        kinds.add(f.kind);
        expect(f.label.length).toBeGreaterThan(0);
        if (f.kind === 'list') walk(f.of);
        if (f.when) expect(fs.some((g) => g.key === f.when!.key)).toBe(true);
      });
    for (const t of sectionTypeList()) {
      expect(t.label && t.group && t.description).toBeTruthy();
      walk(t.fields);
      // A type's empty settings are valid unless it has required words.
      const needs = t.fields.some(
        (f) => 'required' in f && f.required === true,
      );
      expect('settings' in clean(t.type, {})).toBe(!needs);
    }
    expect(HOME_SECTION_KEYS).toContain('hero');
    expect(HOME_SECTION_TYPES.hero.single).toBe(true);
  });
});

describe('homepage order', () => {
  it('needs every section exactly once', () => {
    expect(orderProblem(['b', 'a'], ['a', 'b'])).toBeNull();
    expect(orderProblem(['a'], ['a', 'b'])).toMatch(/Every section/);
    expect(orderProblem(['a', 'a', 'b'], ['a', 'b'])).toMatch(/twice/);
    expect(orderProblem(['c'], ['a'])).toMatch(/no longer exists/);
  });
});
