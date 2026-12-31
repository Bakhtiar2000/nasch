import type { Prisma } from 'src/generated/prisma';

/**
 * "Free from" filtering (M-70, D-102). Allergens are filtered by exclusion:
 * a shopper avoiding nuts wants what has none, not what has some. A product
 * counts only when its allergens are declared, so a product nobody filled in
 * is never shown as nut-free. A product with none of the listed allergens
 * declares the `none` option ("None of these").
 */
export const FREE_FROM_ATTRIBUTES: ReadonlySet<string> = new Set(['allergens']);
export const NONE_OPTION = 'none';

/** In the public query, `x_allergens=nuts,milk`; in the filter map, `!allergens`. */
export const EXCLUDE_PREFIX = '!';

/** Declared for `key`, and declaring none of `values`. */
export function freeFromWhere(
  key: string,
  values: string[],
): Prisma.ProductWhereInput[] {
  return [
    { attributes: { some: { attribute: { key } } } },
    {
      attributes: {
        none: { attribute: { key }, option: { value: { in: values } } },
      },
    },
  ];
}

/** Products in a listing that would remain with `option` excluded. */
export const freeFromCount = (declared: number, containing: number) =>
  Math.max(0, declared - containing);
