import { campaignProblem, campaignState } from './campaign-rules';

const now = new Date('2026-12-23T00:00:00Z');
const d = (days: number) => new Date(now.getTime() + days * 86_400_000);

describe('campaignState', () => {
  it('follows the switch and the window', () => {
    expect(
      campaignState({ isActive: false, startsAt: d(-1), endsAt: d(1) }, now),
    ).toBe('OFF');
    expect(
      campaignState({ isActive: true, startsAt: d(1), endsAt: d(2) }, now),
    ).toBe('SCHEDULED');
    expect(
      campaignState({ isActive: true, startsAt: now, endsAt: d(2) }, now),
    ).toBe('RUNNING');
    expect(
      campaignState({ isActive: true, startsAt: d(-2), endsAt: now }, now),
    ).toBe('ENDED');
    expect(
      campaignState({ isActive: false, startsAt: d(-2), endsAt: d(-1) }, now),
    ).toBe('ENDED');
  });
});

describe('campaignProblem', () => {
  const ok = {
    discountType: 'PERCENT' as const,
    discountValue: 20,
    startsAt: d(0),
    endsAt: d(7),
  };
  it('accepts sensible terms', () => {
    expect(campaignProblem(ok, now)).toBeNull();
    expect(
      campaignProblem(
        { ...ok, discountType: 'FIXED', discountValue: 99.5 },
        now,
      ),
    ).toBeNull();
  });
  it('refuses bad discounts', () => {
    expect(campaignProblem({ ...ok, discountValue: 95 }, now)).toMatch(
      /between 1 and 90/,
    );
    expect(campaignProblem({ ...ok, discountValue: 12.5 }, now)).toMatch(
      /whole number/,
    );
    expect(
      campaignProblem({ ...ok, discountType: 'FIXED', discountValue: 0 }, now),
    ).toMatch(/above 0/);
  });
  it('refuses bad windows', () => {
    expect(campaignProblem({ ...ok, endsAt: ok.startsAt }, now)).toMatch(
      /after the start/,
    );
    expect(
      campaignProblem({ ...ok, startsAt: d(-10), endsAt: d(-1) }, now),
    ).toMatch(/future/);
    expect(campaignProblem({ ...ok, endsAt: d(93) }, now)).toMatch(
      /at most 92/,
    );
  });
});
