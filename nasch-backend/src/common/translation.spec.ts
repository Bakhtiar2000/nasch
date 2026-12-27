import { Locale } from 'src/generated/prisma';
import { pickTranslation, resolveLocale } from './translation';

const req = (query: object = {}, headers: object = {}) =>
  ({ query, headers }) as never;

describe('resolveLocale', () => {
  it('is always English (D-72), whatever the request asks for', () => {
    expect(resolveLocale(req())).toBe('en');
    expect(resolveLocale(req({ lang: 'bn' }))).toBe('en');
    expect(resolveLocale(req({}, { 'accept-language': 'bn-BD' }))).toBe('en');
  });
});

describe('pickTranslation', () => {
  const rows = [
    { locale: Locale.bn, name: 'ডার্ক' },
    { locale: Locale.en, name: 'Dark' },
  ];
  it('prefers English', () => expect(pickTranslation(rows)?.name).toBe('Dark'));
  it('falls back to whatever exists, never to nothing', () => {
    expect(pickTranslation([rows[0]])?.name).toBe('ডার্ক');
    expect(pickTranslation([])).toBeUndefined();
  });
});
