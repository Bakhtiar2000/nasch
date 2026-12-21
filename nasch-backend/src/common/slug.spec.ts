import { slugify, uniqueSlug } from './slug';

describe('slugify', () => {
  it('lowercases words and joins them with single hyphens', () => {
    expect(slugify('  Men’s Running Shoes  ')).toBe('mens-running-shoes');
    expect(slugify('T-Shirts & Polos')).toBe('t-shirts-polos');
    expect(slugify('Size 42 / EU')).toBe('size-42-eu');
  });

  it('keeps letters in other scripts rather than dropping them', () => {
    expect(slugify('শাড়ি কালেকশন')).toBe('শাড়ি-কালেকশন');
  });

  it('is empty for a name with no letters or digits', () => {
    expect(slugify('!!! ---')).toBe('');
  });

  it('never ends on a hyphen after trimming to length', () => {
    const slug = slugify(`${'a'.repeat(119)} b`);
    expect(slug.length).toBeLessThanOrEqual(120);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('uniqueSlug', () => {
  it('takes the plain slug when it is free', async () => {
    await expect(
      uniqueSlug('Summer Sale', () => Promise.resolve(false)),
    ).resolves.toBe('summer-sale');
  });

  it('numbers the slug until it finds a free one', async () => {
    const used = new Set(['summer-sale', 'summer-sale-2']);
    await expect(
      uniqueSlug('Summer Sale', (s) => Promise.resolve(used.has(s))),
    ).resolves.toBe('summer-sale-3');
  });

  it('falls back when the name has nothing to slug', async () => {
    await expect(
      uniqueSlug('***', () => Promise.resolve(false), 'brand'),
    ).resolves.toBe('brand');
  });
});
