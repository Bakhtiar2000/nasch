import { Locale } from 'src/generated/prisma';
import { pickTranslation, resolveLocale } from './translation';

const req = (query: object = {}, headers: object = {}) =>
  ({ query, headers }) as never;

describe('resolveLocale', () => {
  it('defaults to Bengali', () => expect(resolveLocale(req())).toBe('bn'));
  it('honours ?lang', () =>
    expect(resolveLocale(req({ lang: 'en' }))).toBe('en'));
  it('ignores an unknown ?lang and reads Accept-Language', () => {
    expect(
      resolveLocale(
        req({ lang: 'fr' }, { 'accept-language': 'en-US,en;q=0.9' }),
      ),
    ).toBe('en');
    expect(resolveLocale(req({}, { 'accept-language': 'bn-BD' }))).toBe('bn');
  });
});

describe('pickTranslation', () => {
  const rows = [
    { locale: Locale.en, name: 'Dark' },
    { locale: Locale.bn, name: 'ডার্ক' },
  ];
  it('prefers the requested locale', () =>
    expect(pickTranslation(rows, Locale.bn)?.name).toBe('ডার্ক'));
  it('falls back to English, never to nothing', () => {
    expect(pickTranslation([rows[0]], Locale.bn)?.name).toBe('Dark');
    expect(pickTranslation([], Locale.bn)).toBeUndefined();
  });
});
