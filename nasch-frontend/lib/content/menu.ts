import { localePath, type Locale } from "../i18n";

/** An https address leaves the site; everything else is one of our paths. */
export const isExternal = (href: string) => /^https:\/\//i.test(href);

/**
 * Where a menu link goes for this reader: our paths get the reader's language
 * prefix (the API stores them without one), outside addresses stay as given.
 */
export function menuHref(locale: Locale, href: string): string {
  return isExternal(href) ? href : localePath(locale, href);
}
