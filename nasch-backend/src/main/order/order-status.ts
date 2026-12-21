import type { OrderStatus } from 'src/generated/prisma';

/**
 * What an order's status may become, decided here and nowhere else
 * (docs/ORDER_LIFECYCLE.md §1). RETURNED has no arrow a person can take:
 * only the return flow reaches it.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['PREPARING', 'READY_TO_SHIP', 'CANCELLED'],
  PREPARING: ['READY_TO_SHIP', 'CANCELLED'],
  READY_TO_SHIP: ['SHIPPED', 'DELIVERED', 'CANCELLED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED', 'RETURN_REQUESTED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'RETURN_REQUESTED'],
  DELIVERED: ['RETURN_REQUESTED'],
  RETURN_REQUESTED: ['RETURNED', 'DELIVERED'],
  CANCELLED: [],
  REJECTED: [],
  RETURNED: [],
};

/** Statuses only the return module may set (never a console action). */
export const RETURN_FLOW_ONLY: readonly OrderStatus[] = [
  'RETURN_REQUESTED',
  'RETURNED',
];

/** Cancelling or rejecting gives the stock back. */
export const RESTOCKS: readonly OrderStatus[] = ['CANCELLED', 'REJECTED'];

export const canTransition = (from: OrderStatus, to: OrderStatus): boolean =>
  ORDER_TRANSITIONS[from].includes(to);

/** A customer may cancel on their own only before staff accept the order. */
export const customerCanCancel = (status: OrderStatus): boolean =>
  status === 'PENDING';
