import { OrderStatus } from 'src/generated/prisma';
import {
  ORDER_TRANSITIONS,
  RETURN_FLOW_ONLY,
  canHold,
  canMove,
  canTransition,
  customerCanCancel,
  endsHold,
} from './order-status';

describe('order status map', () => {
  it('covers every status', () => {
    expect(Object.keys(ORDER_TRANSITIONS).sort()).toEqual(
      Object.values(OrderStatus).sort(),
    );
  });
  it('has no way out of a finished order', () => {
    for (const s of ['CANCELLED', 'REJECTED', 'RETURNED'] as const)
      expect(ORDER_TRANSITIONS[s]).toEqual([]);
  });
  it('only ever points at real statuses', () => {
    for (const to of Object.values(ORDER_TRANSITIONS).flat())
      expect(Object.values(OrderStatus)).toContain(to);
  });
  it('does not let a skip happen', () => {
    expect(canTransition('PENDING', 'SHIPPED')).toBe(false);
    expect(canTransition('PENDING', 'CONFIRMED')).toBe(true);
    expect(canTransition('DELIVERED', 'CANCELLED')).toBe(false);
  });
  it('keeps return statuses for the return flow', () => {
    expect(RETURN_FLOW_ONLY).toContain('RETURNED');
  });
  it('lets a customer cancel only a pending order', () => {
    expect(customerCanCancel('PENDING')).toBe(true);
    expect(customerCanCancel('CONFIRMED')).toBe(false);
  });
});

describe('hold', () => {
  it('can be placed until the parcel leaves', () => {
    expect(canHold('PENDING')).toBe(true);
    expect(canHold('READY_TO_SHIP')).toBe(true);
    for (const s of ['SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'] as const)
      expect(canHold(s)).toBe(false);
  });

  it('lets a held order be confirmed or ended, nothing else', () => {
    expect(canMove('PENDING', 'CONFIRMED', true)).toBe(true);
    expect(canMove('PENDING', 'REJECTED', true)).toBe(true);
    expect(canMove('PROCESSING', 'CANCELLED', true)).toBe(true);
    expect(canMove('CONFIRMED', 'PROCESSING', true)).toBe(false);
    expect(canMove('READY_TO_SHIP', 'SHIPPED', true)).toBe(false);
    expect(canMove('CONFIRMED', 'PROCESSING', false)).toBe(true);
    // The map still applies.
    expect(canMove('PENDING', 'DELIVERED', false)).toBe(false);
  });

  it('ends with the order', () => {
    expect(endsHold('CANCELLED')).toBe(true);
    expect(endsHold('REJECTED')).toBe(true);
    expect(endsHold('CONFIRMED')).toBe(false);
  });
});
