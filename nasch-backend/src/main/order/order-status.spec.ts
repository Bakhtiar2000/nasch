import { OrderStatus } from 'src/generated/prisma';
import {
  ORDER_TRANSITIONS,
  RETURN_FLOW_ONLY,
  canTransition,
  customerCanCancel,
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
