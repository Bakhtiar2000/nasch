import {
  changedPaths,
  indexNowPayload,
  isIndexNowKey,
  MAX_URLS,
} from './indexnow';

describe('isIndexNowKey', () => {
  it('accepts the protocol shape only', () => {
    expect(isIndexNowKey('a1b2c3d4')).toBe(true);
    expect(isIndexNowKey('short')).toBe(false);
    expect(isIndexNowKey('has space here')).toBe(false);
    expect(isIndexNowKey('x'.repeat(129))).toBe(false);
  });
});

describe('indexNowPayload', () => {
  it('makes absolute, unique URLs on the site with the key location', () => {
    expect(
      indexNowPayload('https://nasch.example/', 'a1b2c3d4e5', [
        '/product/velvet',
        '/product/velvet',
        '/collection/eid gifts',
        '//evil.example/x',
        'https://elsewhere.example/',
      ]),
    ).toEqual({
      host: 'nasch.example',
      key: 'a1b2c3d4e5',
      keyLocation: 'https://nasch.example/indexnow-key.txt',
      urlList: [
        'https://nasch.example/product/velvet',
        'https://nasch.example/collection/eid%20gifts',
      ],
    });
  });

  it('is null with nothing to send and caps the list', () => {
    expect(indexNowPayload('https://n.example', 'a1b2c3d4', [])).toBeNull();
    const many = Array.from({ length: MAX_URLS + 5 }, (_, i) => `/p/${i}`);
    expect(
      indexNowPayload('https://n.example', 'a1b2c3d4', many)?.urlList,
    ).toHaveLength(MAX_URLS);
  });
});

describe('changedPaths', () => {
  it('names each page and the listing it appears on', () => {
    expect(
      changedPaths({
        products: ['velvet'],
        collections: ['eid'],
        pages: [
          { kind: 'PAGE', slug: 'about' },
          { kind: 'POST', slug: 'news' },
        ],
      }),
    ).toEqual([
      '/product/velvet',
      '/collection/eid',
      '/about',
      '/blog/news',
      '/shop',
      '/collections',
      '/blog',
    ]);
    expect(changedPaths({ products: [], collections: [], pages: [] })).toEqual(
      [],
    );
  });
});
