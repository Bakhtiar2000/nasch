import type { Request } from 'express';
import { Locale } from 'src/generated/prisma';

/**
 * The site runs in English only (D-72). The schema still has a locale per
 * translation row and per customer, so reads keep asking for one; it is
 * always English, and a request's `?lang=` or `Accept-Language` is ignored.
 */
export const DEFAULT_LOCALE: Locale = Locale.en;

export function resolveLocale(
  _req?: Pick<Request, 'query' | 'headers'>,
): Locale {
  return DEFAULT_LOCALE;
}

type WithLocale = { locale: Locale };

/** The English row, else whatever row exists (older content may have only Bengali). */
export function pickTranslation<T extends WithLocale>(
  rows: T[] | undefined,
  locale: Locale = DEFAULT_LOCALE,
): T | undefined {
  if (!rows?.length) return undefined;
  return (
    rows.find((r) => r.locale === locale) ??
    rows.find((r) => r.locale === Locale.en) ??
    rows[0]
  );
}
