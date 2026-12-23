import { LOCALES, localePath, type Locale } from "./i18n";

/**
 * The public origin of the storefront, for absolute URLs in canonical links,
 * Open Graph, JSON-LD and the sitemap. Server-side only (SITE_URL).
 */
export const SITE_URL = (
  process.env.SITE_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

export const absolute = (path: string) =>
  `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * Canonical + hreflang for one page. Query strings (filters, sort, page) are
 * never part of the canonical: a filtered listing points at the listing.
 * Bengali is the default, so it is also `x-default`.
 */
export function localeAlternates(path: string, lang: Locale) {
  const languages: Record<string, string> = {};
  for (const l of LOCALES) languages[l] = localePath(l, path);
  languages["x-default"] = localePath("bn", path);
  return { canonical: localePath(lang, path), languages };
}

/** schema.org BreadcrumbList from (name, path) pairs, absolute URLs. */
export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absolute(it.path),
    })),
  };
}

/**
 * JSON for a `<script type="application/ld+json">`. `<` is escaped so a
 * product name can never close the script tag.
 */
export const jsonLdScript = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c");

/** Public store settings the Organization block may use (all optional). */
export interface StoreContact {
  name?: string | null;
  supportPhone?: string | null;
  supportEmail?: string | null;
}

const filled = (v: string | null | undefined) => {
  const t = v?.trim();
  return t ? t : undefined;
};

/**
 * schema.org Organization for the home page. Contact details appear only when
 * the owner has set them in the console; nothing is invented. The name falls
 * back to the brand.
 */
export function organizationJsonLd(store: StoreContact) {
  const telephone = filled(store.supportPhone);
  const email = filled(store.supportEmail);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: filled(store.name) ?? "NASCH",
    url: absolute("/"),
    ...(telephone || email
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer service",
            areaServed: "BD",
            availableLanguage: ["bn", "en"],
            ...(telephone ? { telephone } : {}),
            ...(email ? { email } : {}),
          },
        }
      : {}),
  };
}

/**
 * The shared-link picture used when a page has none (app/opengraph-image.tsx).
 * Next drops the file-convention image as soon as a page sets its own
 * `openGraph`, so every page that does passes its picture through `ogImages`.
 */
export const DEFAULT_OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "NASCH: a little bite of delight",
};

export const ogImages = (src: string | null | undefined) =>
  src ? [src] : [DEFAULT_OG_IMAGE];
