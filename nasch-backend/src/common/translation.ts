import type { Request } from 'express';
import { Locale } from 'src/generated/prisma';

export const DEFAULT_LOCALE: Locale = Locale.bn;

/** `?lang=en|bn`, else `Accept-Language`, else Bengali (D-13). */
export function resolveLocale(req: Pick<Request, 'query' | 'headers'>): Locale {
  const q = req.query?.lang;
  if (q === 'en' || q === 'bn') return q;
  const header = String(req.headers?.['accept-language'] ?? '')
    .toLowerCase()
    .split(',')[0]
    ?.trim();
  if (header?.startsWith('en')) return Locale.en;
  return DEFAULT_LOCALE;
}

type WithLocale = { locale: Locale };

/** The wanted locale's row, else the other one (bn → en fallback, never machine translation). */
export function pickTranslation<T extends WithLocale>(
  rows: T[] | undefined,
  locale: Locale,
): T | undefined {
  if (!rows?.length) return undefined;
  return (
    rows.find((r) => r.locale === locale) ??
    rows.find((r) => r.locale === Locale.en) ??
    rows[0]
  );
}
