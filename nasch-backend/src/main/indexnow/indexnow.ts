/**
 * IndexNow (M-54, D-85): tells Bing, Yandex, Seznam, Naver and the other
 * IndexNow engines which public addresses changed, so they recrawl within
 * minutes instead of days. Google does not take part; it reads the sitemap.
 * Pure rules; the scheduler sends.
 */

/** The shared endpoint forwards to every participating engine. */
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
/** Where the storefront serves the key (app/indexnow-key.txt). */
export const KEY_PATH = '/indexnow-key.txt';
/** The protocol's limit per request. */
export const MAX_URLS = 10_000;

/** The protocol allows 8–128 characters: letters, digits and hyphens. */
export const isIndexNowKey = (key: string): boolean =>
  /^[a-zA-Z0-9-]{8,128}$/.test(key);

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

/**
 * The request body for these site paths: absolute, each once, at most the
 * protocol's limit. Null when there is nothing to send.
 */
export function indexNowPayload(
  siteUrl: string,
  key: string,
  paths: string[],
): IndexNowPayload | null {
  const site = new URL(siteUrl);
  const origin = site.origin;
  const urlList = [
    ...new Set(
      paths
        .filter((p) => p.startsWith('/') && !p.startsWith('//'))
        .map((p) => `${origin}${encodeURI(p)}`),
    ),
  ].slice(0, MAX_URLS);
  if (!urlList.length) return null;
  return {
    host: site.host,
    key,
    keyLocation: `${origin}${KEY_PATH}`,
    urlList,
  };
}

export interface ChangedPages {
  products: string[];
  collections: string[];
  pages: { kind: 'PAGE' | 'POST'; slug: string }[];
}

/** Site paths of what changed; the shop's listing pages when products moved. */
export function changedPaths(c: ChangedPages): string[] {
  const paths = [
    ...c.products.map((s) => `/product/${s}`),
    ...c.collections.map((s) => `/collection/${s}`),
    ...c.pages.map((p) =>
      p.kind === 'POST' ? `/blog/${p.slug}` : `/${p.slug}`,
    ),
  ];
  if (c.products.length) paths.push('/shop');
  if (c.collections.length) paths.push('/collections');
  if (c.pages.some((p) => p.kind === 'POST')) paths.push('/blog');
  return paths;
}
