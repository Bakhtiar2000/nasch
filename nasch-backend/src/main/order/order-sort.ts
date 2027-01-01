import type { Prisma } from 'src/generated/prisma';

/** How the console's order list can be sorted; newest first by default. */
export const ORDER_SORTS = [
  'newest',
  'oldest',
  'totalHigh',
  'totalLow',
] as const;
export type OrderSort = (typeof ORDER_SORTS)[number];

/** The ORDER BY for a sort; the order number breaks ties, so pages never overlap. */
export function orderByOf(
  sort: OrderSort | undefined,
): Prisma.OrderOrderByWithRelationInput[] {
  switch (sort) {
    case 'oldest':
      return [{ placedAt: 'asc' }, { orderNumber: 'asc' }];
    case 'totalHigh':
      return [{ total: 'desc' }, { placedAt: 'desc' }, { orderNumber: 'desc' }];
    case 'totalLow':
      return [{ total: 'asc' }, { placedAt: 'desc' }, { orderNumber: 'desc' }];
    default:
      return [{ placedAt: 'desc' }, { orderNumber: 'desc' }];
  }
}
