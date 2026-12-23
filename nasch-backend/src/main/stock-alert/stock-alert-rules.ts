/** Why a back-in-stock alert cannot be set for this variant, or null if it can. */
export function alertProblem(
  v: {
    status: string;
    stockQuantity: number | null;
    product: { status: string };
  } | null,
): 'not-found' | 'in-stock' | 'not-tracked' | null {
  if (!v || v.status !== 'ACTIVE' || v.product.status !== 'ACTIVE')
    return 'not-found';
  // Made-to-order variants have no stock to run out of.
  if (v.stockQuantity === null) return 'not-tracked';
  if (v.stockQuantity > 0) return 'in-stock';
  return null;
}

/** The storefront page of a product; Bengali is the unprefixed default (D-13). */
export function productUrl(base: string, locale: string, slug: string) {
  const root = base.replace(/\/+$/, '');
  const prefix = locale === 'en' ? '/en' : '';
  return `${root}${prefix}/product/${encodeURIComponent(slug)}`;
}

/** First name for a short message. */
export const firstName = (fullName: string) =>
  fullName.trim().split(/\s+/)[0] || fullName;
