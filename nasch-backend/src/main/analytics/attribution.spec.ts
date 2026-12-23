import {
  anonymousKey,
  attributionOf,
  isBot,
  landingPath,
  normalizeTouch,
  referrerHost,
} from './attribution';

const now = new Date('2026-12-23T12:00:00Z');
const own = 'nasch.com.bd';

describe('normalizeTouch', () => {
  it('lets UTM parameters win, lower-casing source and medium', () => {
    expect(
      normalizeTouch(
        {
          source: ' Facebook ',
          medium: 'CPC',
          campaign: 'Eid-2026',
          referrer: 'https://www.google.com/',
          landingPath: '/en/collection/eid?utm_source=facebook#top',
        },
        own,
        now,
      ),
    ).toEqual({
      source: 'facebook',
      medium: 'cpc',
      campaign: 'Eid-2026',
      content: null,
      term: null,
      referrerHost: 'google.com',
      landingPath: '/en/collection/eid',
      at: null,
    });
  });

  it('names search, social and referral traffic from the referrer', () => {
    const by = (referrer: string) => normalizeTouch({ referrer }, own, now);
    expect(by('https://www.google.com.bd/')).toMatchObject({
      source: 'google',
      medium: 'organic',
    });
    expect(by('https://l.facebook.com/l.php?u=x')).toMatchObject({
      source: 'facebook',
      medium: 'social',
    });
    expect(by('https://t.co/abc')).toMatchObject({
      source: 'x',
      medium: 'social',
    });
    expect(by('https://blog.example.org/post')).toMatchObject({
      source: 'blog.example.org',
      medium: 'referral',
    });
  });

  it('treats no referrer, our own site and junk as direct', () => {
    expect(normalizeTouch({}, own, now)).toMatchObject({
      source: '(direct)',
      medium: '(none)',
    });
    expect(
      normalizeTouch({ referrer: 'https://www.nasch.com.bd/en' }, own, now)
        .source,
    ).toBe('(direct)');
    expect(
      normalizeTouch({ referrer: 'javascript:alert(1)' }, own, now).source,
    ).toBe('(direct)');
  });

  it('keeps a sane timestamp only', () => {
    expect(normalizeTouch({ at: '2026-12-20T10:00:00Z' }, own, now).at).toBe(
      '2026-12-20T10:00:00.000Z',
    );
    expect(
      normalizeTouch({ at: '2030-01-01T00:00:00Z' }, own, now).at,
    ).toBeNull();
    expect(normalizeTouch({ at: 'yesterday' }, own, now).at).toBeNull();
  });
});

describe('attributionOf', () => {
  it('fills a missing touch from the other, and is null with none', () => {
    const a = attributionOf(undefined, { source: 'newsletter' }, own, now);
    expect(a?.first.source).toBe('newsletter');
    expect(a?.last.source).toBe('newsletter');
    expect(attributionOf(undefined, undefined, own, now)).toBeNull();
  });
});

describe('helpers', () => {
  it('keeps only a site path', () => {
    expect(landingPath('//evil.com/x')).toBeNull();
    expect(landingPath('https://x.com/')).toBeNull();
    expect(landingPath('/?a=1')).toBe('/');
    expect(referrerHost('not a url')).toBeNull();
  });

  it('hashes only well-formed ids, stably, and not to the id', () => {
    const id = 'a'.repeat(32);
    const k = anonymousKey('secret', id);
    expect(k).toMatch(/^[0-9a-f]{32}$/);
    expect(k).toBe(anonymousKey('secret', id));
    expect(k).not.toBe(anonymousKey('other', id));
    expect(k).not.toBe(id);
    expect(anonymousKey('secret', 'short')).toBeNull();
    expect(anonymousKey('', id)).toBeNull();
  });

  it('spots crawlers and scripts', () => {
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(isBot('Mozilla/5.0 HeadlessChrome/120')).toBe(true);
    expect(isBot(undefined)).toBe(true);
    expect(
      isBot('Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile Safari/537.36'),
    ).toBe(false);
  });
});
