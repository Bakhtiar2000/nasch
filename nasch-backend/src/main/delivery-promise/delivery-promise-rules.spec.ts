import { arrivalDay, cutoffAhead, dispatchDay } from './delivery-promise-rules';

// 29 December 2026, 10:00 and 17:00 in Dhaka.
const morning = new Date('2026-12-29T04:00:00Z');
const evening = new Date('2026-12-29T11:00:00Z');
const none = new Set<string>();

describe('delivery promise rules (D-101)', () => {
  it('gives the cut-off instant only while it is ahead', () => {
    expect(cutoffAhead(morning, 16)?.toISOString()).toBe(
      '2026-12-29T10:00:00.000Z',
    );
    expect(cutoffAhead(evening, 16)).toBeNull();
  });

  it('dispatches today before the cut-off, tomorrow after, past closed days', () => {
    expect(dispatchDay(morning, 16, none)).toBe('2026-12-29');
    expect(dispatchDay(evening, 16, none)).toBe('2026-12-30');
    expect(
      dispatchDay(evening, 16, new Set(['2026-12-30', '2026-12-31'])),
    ).toBe('2027-01-01');
  });

  it('estimates arrival only when the owner set a number of days', () => {
    expect(arrivalDay('2026-12-29', 1)).toBe('2026-12-30');
    expect(arrivalDay('2026-12-29', 0)).toBeNull();
  });
});
