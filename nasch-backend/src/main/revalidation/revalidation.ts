import { SetMetadata } from '@nestjs/common';

/**
 * The storefront's cache tags (nasch-frontend `cacheTag(...)`). Public pages
 * cache API reads for minutes; a console change names the tags it makes stale
 * and the storefront drops them at once (D-55).
 */
export const CACHE_TAGS = [
  'catalogue',
  'content',
  'reviews',
  'settings',
] as const;
export type CacheTag = (typeof CACHE_TAGS)[number];

export const REVALIDATES = 'nasch:revalidates';

/**
 * On a controller or a route: after a successful POST/PUT/PATCH/DELETE the
 * storefront refreshes these tags. Reads never do; a failed request never does.
 */
export const Revalidates = (...tags: CacheTag[]) =>
  SetMetadata(REVALIDATES, tags);
