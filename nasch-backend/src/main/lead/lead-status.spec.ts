import {
  CONVERTIBLE_ORDER,
  LEAD_FLOW,
  canMove,
  isOverdue,
  leadRef,
  parseLeadRef,
} from './lead-status';

describe('lead status', () => {
  it('never lets anyone pick CONVERTED by hand', () => {
    for (const to of Object.values(LEAD_FLOW))
      expect(to).not.toContain('CONVERTED');
    expect(LEAD_FLOW.CONVERTED).toEqual([]);
  });
  it('reopens a lost lead but not a converted one', () => {
    expect(canMove('LOST', 'CONTACTED')).toBe(true);
    expect(canMove('CONVERTED', 'CONTACTED')).toBe(false);
    expect(canMove('NEW', 'NEW')).toBe(false);
  });
  it('treats cancelled and refused orders as not converted', () => {
    expect(CONVERTIBLE_ORDER('PENDING')).toBe(true);
    expect(CONVERTIBLE_ORDER('DELIVERED')).toBe(true);
    expect(CONVERTIBLE_ORDER('CANCELLED')).toBe(false);
    expect(CONVERTIBLE_ORDER('REJECTED')).toBe(false);
  });
  it('is overdue only while open and past its follow-up', () => {
    const now = new Date('2026-12-23T06:00:00Z');
    const past = new Date('2026-12-23T05:00:00Z');
    expect(isOverdue({ status: 'CONTACTED', nextFollowUpAt: past }, now)).toBe(
      true,
    );
    expect(isOverdue({ status: 'LOST', nextFollowUpAt: past }, now)).toBe(
      false,
    );
    expect(isOverdue({ status: 'NEW', nextFollowUpAt: null }, now)).toBe(false);
    expect(
      isOverdue({ status: 'NEW', nextFollowUpAt: new Date('2026-12-24') }, now),
    ).toBe(false);
  });
  it('reads a reference in the forms staff type', () => {
    expect(leadRef(1042)).toBe('L-1042');
    expect(parseLeadRef('L-1042')).toBe(1042);
    expect(parseLeadRef('l1042')).toBe(1042);
    expect(parseLeadRef('1042')).toBe(1042);
    expect(parseLeadRef('Nadia')).toBeNull();
  });
});
