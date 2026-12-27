import { cleanCouponCode, pickLive, triggerProblem } from './popup-rules';

const at = (iso: string) => new Date(iso);

describe('triggerProblem', () => {
  it('bounds the delay and the scroll depth', () => {
    expect(triggerProblem('DELAY', 0)).toBeNull();
    expect(triggerProblem('DELAY', 121)).toMatch(/seconds/);
    expect(triggerProblem('DELAY', 2.5)).toMatch(/seconds/);
    expect(triggerProblem('SCROLL', 4)).toMatch(/per cent/);
    expect(triggerProblem('SCROLL', 60)).toBeNull();
    expect(triggerProblem('EXIT', 999)).toBeNull();
  });
});

describe('cleanCouponCode', () => {
  it('upper-cases a code and refuses odd ones', () => {
    expect(cleanCouponCode(' eid-25 ')).toBe('EID-25');
    expect(cleanCouponCode('ab')).toBeNull();
    expect(cleanCouponCode('-EID')).toBeNull();
    expect(cleanCouponCode('EID 25')).toBeNull();
  });
});

describe('pickLive', () => {
  const row = (
    id: string,
    over: Partial<{
      isActive: boolean;
      startsAt: Date | null;
      endsAt: Date | null;
      priority: number;
      updatedAt: Date;
    }> = {},
  ) => ({
    id,
    isActive: true,
    startsAt: null,
    endsAt: null,
    priority: 0,
    updatedAt: at('2026-12-01T00:00:00Z'),
    ...over,
  });
  const now = at('2026-12-27T10:00:00Z');

  it('takes the lowest priority, then the newest edit', () => {
    expect(
      pickLive(
        [
          row('b', { priority: 1 }),
          row('a', { updatedAt: at('2026-12-02T00:00:00Z') }),
          row('c'),
        ],
        now,
      )?.id,
    ).toBe('a');
  });

  it('skips pop-ups that are off, not started or over', () => {
    expect(
      pickLive(
        [
          row('off', { isActive: false }),
          row('later', { startsAt: at('2026-12-28T00:00:00Z') }),
          row('over', { endsAt: at('2026-12-27T09:00:00Z') }),
        ],
        now,
      ),
    ).toBeNull();
  });
});
