import {
  bannerState,
  cleanBlocks,
  cleanMenu,
  MAX_MENU_ITEMS,
  contentState,
  hrefProblem,
  normalizePath,
  redirectProblem,
  renamePlan,
  isReservedSlug,
} from './content-rules';

const own = (u: string) => u.startsWith('https://media.nasch.test/');
const NOW = new Date('2026-12-23T00:00:00Z');

describe('content blocks', () => {
  it('keeps known blocks, trims text and drops unknown fields', () => {
    const r = cleanBlocks(
      [
        { type: 'heading', text: '  Our story ', level: 3, style: 'red' },
        { type: 'paragraph', text: 'Made in Dhaka.\nBy hand.' },
        { type: 'list', items: ['Dark', 'Milk'], ordered: true },
        { type: 'quote', text: 'Delight', cite: '' },
        {
          type: 'image',
          url: 'https://media.nasch.test/media/a.webp',
          alt: 'A box of truffles',
        },
        { type: 'link', label: 'Shop', href: '/shop?sort=newest' },
        { type: 'faq', question: 'Do you deliver?', answer: 'Yes, in Dhaka.' },
      ],
      own,
    );
    expect(r).toEqual({
      blocks: [
        { type: 'heading', text: 'Our story', level: 3 },
        { type: 'paragraph', text: 'Made in Dhaka.\nBy hand.' },
        { type: 'list', items: ['Dark', 'Milk'], ordered: true },
        { type: 'quote', text: 'Delight' },
        {
          type: 'image',
          url: 'https://media.nasch.test/media/a.webp',
          alt: 'A box of truffles',
        },
        { type: 'link', label: 'Shop', href: '/shop?sort=newest' },
        { type: 'faq', question: 'Do you deliver?', answer: 'Yes, in Dhaka.' },
      ],
    });
  });

  it('refuses HTML-ish block types, foreign images and missing alt text', () => {
    expect(cleanBlocks([{ type: 'html', html: '<script>' }], own)).toEqual({
      problem: 'Block 1: unknown block type',
    });
    expect(
      cleanBlocks(
        [{ type: 'image', url: 'https://evil.test/x.png', alt: 'x' }],
        own,
      ),
    ).toEqual({ problem: 'Block 1: upload the image here first' });
    expect(
      cleanBlocks(
        [{ type: 'image', url: 'https://media.nasch.test/m/a.webp', alt: ' ' }],
        own,
      ),
    ).toMatchObject({ problem: expect.stringMatching(/alt text/) });
    expect(cleanBlocks('nope', own)).toEqual({
      problem: 'Blocks must be a list',
    });
    expect(
      cleanBlocks(Array(101).fill({ type: 'paragraph', text: 'x' }), own),
    ).toMatchObject({ problem: expect.stringMatching(/at most 100/) });
  });

  it('accepts only site paths and https links', () => {
    expect(hrefProblem('/blog/our-story')).toBeNull();
    expect(hrefProblem('https://facebook.com/nasch')).toBeNull();
    for (const bad of [
      'javascript:alert(1)',
      '//evil.test',
      '/\\evil.test',
      'http://plain.test',
      'https://user:pw@x.test',
      'data:text/html,hi',
      'shop',
    ])
      expect(hrefProblem(bad)).not.toBeNull();
  });
});

describe('states', () => {
  it('tells draft, scheduled and live apart', () => {
    expect(contentState({ status: 'DRAFT', publishAt: null }, NOW)).toBe(
      'DRAFT',
    );
    expect(
      contentState(
        { status: 'PUBLISHED', publishAt: new Date('2026-12-24T00:00:00Z') },
        NOW,
      ),
    ).toBe('SCHEDULED');
    expect(contentState({ status: 'PUBLISHED', publishAt: NOW }, NOW)).toBe(
      'LIVE',
    );
  });

  it('shows a banner only while it is on and inside its window', () => {
    const at = (s?: string, e?: string, on = true) =>
      bannerState(
        {
          isActive: on,
          startsAt: s ? new Date(s) : null,
          endsAt: e ? new Date(e) : null,
        },
        NOW,
      );
    expect(at(undefined, undefined, false)).toBe('OFF');
    expect(at()).toBe('LIVE');
    expect(at('2026-12-24T00:00:00Z')).toBe('SCHEDULED');
    expect(at(undefined, '2026-12-23T00:00:00Z')).toBe('ENDED');
  });
});

describe('redirects', () => {
  it('normalises the old address', () => {
    expect(normalizePath('/en/Product/Old-Box/')).toBe('/product/old-box');
    expect(normalizePath('/bn')).toBe('/');
    expect(normalizePath('/%E0%A6%95')).toBe('/ক');
    expect(normalizePath('/x?y=1')).toBeNull();
    expect(normalizePath('//evil.test')).toBeNull();
    expect(normalizePath('shop')).toBeNull();
  });

  it('refuses loops, chains and the home page', () => {
    const existing = [{ fromPath: '/a', toPath: '/b' }];
    expect(redirectProblem('/c', '/shop', existing)).toBeNull();
    expect(redirectProblem('/', '/shop', existing)).toMatch(/home page/);
    expect(redirectProblem('/c', '/C/', existing)).toMatch(/itself/);
    expect(redirectProblem('/c', '/a', existing)).toMatch(/itself redirected/);
    expect(redirectProblem('/b', '/shop', existing)).toMatch(/points here/);
    expect(redirectProblem('/c', 'javascript:x', existing)).not.toBeNull();
  });
});

describe('reserved slugs', () => {
  it('refuses storefront routes and the shared-link image', () => {
    expect(isReservedSlug('shop')).toBe(true);
    expect(isReservedSlug('opengraph-image-13a52b')).toBe(true);
    expect(isReservedSlug('about-us')).toBe(false);
  });
});

describe('navigation menus (D-58)', () => {
  const link = (href: string, label = 'Gifts') => ({
    labelBn: `উপহার ${label}`,
    labelEn: label,
    href,
  });

  it('keeps the order, trims labels and drops a language prefix', () => {
    const r = cleanMenu([
      {
        labelBn: '  উপহার ',
        labelEn: ' Gifts  ',
        href: ' /en/collection/eid ',
      },
      link('/bn', 'Home'),
      link('/shop?sort=newest', 'New'),
      link('https://wa.me/8801700000000', 'Chat'),
      link('/english-toffee', 'Toffee'),
    ]);
    expect(r).toEqual({
      items: [
        { labelBn: 'উপহার', labelEn: 'Gifts', href: '/collection/eid' },
        expect.objectContaining({ href: '/' }),
        expect.objectContaining({ href: '/shop?sort=newest' }),
        expect.objectContaining({ href: 'https://wa.me/8801700000000' }),
        // only a whole "/en" segment is a language prefix
        expect.objectContaining({ href: '/english-toffee' }),
      ],
    });
  });

  it('refuses unsafe or foreign-looking links, naming the row', () => {
    for (const href of [
      'javascript:alert(1)',
      'http://example.com',
      '//evil.example',
      'shop',
      'https://user:pw@example.com',
      '/a b',
    ])
      expect(cleanMenu([link('/shop'), link(href, 'Bad')])).toEqual({
        problem: expect.stringMatching(/^Link 2: /),
      });
  });

  it('needs an English label, short enough; Bengali is optional (D-72)', () => {
    expect(cleanMenu([{ labelBn: ' ', labelEn: 'Gifts', href: '/' }])).toEqual({
      items: [{ labelBn: null, labelEn: 'Gifts', href: '/' }],
    });
    expect(cleanMenu([{ labelEn: 'Gifts', href: '/' }])).toEqual({
      items: [{ labelBn: null, labelEn: 'Gifts', href: '/' }],
    });
    expect(cleanMenu([{ labelBn: 'উপহার', labelEn: ' ', href: '/' }])).toEqual({
      problem: expect.stringMatching(/give it a label/),
    });
    expect(cleanMenu([link('/', 'x'.repeat(41))])).toEqual({
      problem: expect.stringMatching(/give it a label/),
    });
  });

  it('refuses the same link twice, whatever the prefix or case', () => {
    expect(cleanMenu([link('/Shop'), link('/en/shop', 'Again')])).toEqual({
      problem: 'Link 2: /shop is already in this menu',
    });
  });

  it('caps the length and accepts an empty menu', () => {
    const many = Array.from({ length: MAX_MENU_ITEMS + 1 }, (_, i) =>
      link(`/p${i}`),
    );
    expect(cleanMenu(many)).toEqual({
      problem: expect.stringMatching(/at most/),
    });
    expect(cleanMenu(many.slice(0, MAX_MENU_ITEMS))).toHaveProperty('items');
    expect(cleanMenu([])).toEqual({ items: [] });
  });
});

describe('renamePlan (D-84)', () => {
  const r = (id: string, fromPath: string, toPath: string) => ({
    id,
    fromPath,
    toPath,
  });

  it('sends the old address to the new one', () => {
    expect(renamePlan('/product/old', '/product/new', [])).toEqual({
      remove: [],
      repoint: [],
      create: { fromPath: '/product/old', toPath: '/product/new' },
    });
  });

  it('collapses chains: earlier redirects to the old address follow it', () => {
    const plan = renamePlan('/product/b', '/product/c', [
      r('1', '/product/a', '/product/b'),
      r('2', '/product/x', '/Product/B/'),
      r('3', '/product/y', '/shop'),
    ]);
    expect(plan.repoint).toEqual(['1', '2']);
    expect(plan.remove).toEqual([]);
  });

  it('removes a redirect away from the new address (a rename back)', () => {
    const plan = renamePlan('/product/b', '/product/a', [
      r('1', '/product/a', '/product/b'),
    ]);
    expect(plan.remove).toEqual(['1']);
    expect(plan.repoint).toEqual([]);
    expect(plan.create).toEqual({
      fromPath: '/product/b',
      toPath: '/product/a',
    });
  });

  it('does nothing for an unchanged, invalid or home address', () => {
    const none = { remove: [], repoint: [], create: null };
    expect(renamePlan('/product/a', '/PRODUCT/A', [])).toEqual(none);
    expect(renamePlan('nope', '/product/a', [])).toEqual(none);
    expect(renamePlan('/', '/shop', [])).toEqual(none);
  });
});
