import { isSegment, segmentCutoffs, tagName } from './segment-rules';

const rule = {
  newWithinDays: 30,
  highValueMinSpend: 10000,
  frequentMinOrders: 3,
  frequentWithinDays: 90,
  atRiskAfterDays: 45,
  inactiveAfterDays: 90,
  abandonedAfterHours: 3,
};
const now = new Date('2026-12-23T00:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe('segmentCutoffs', () => {
  it('turns the rule into dates', () => {
    const c = segmentCutoffs(rule, now);
    expect(c.newFrom).toEqual(daysAgo(30));
    expect(c.frequentFrom).toEqual(daysAgo(90));
    expect(c.atRiskBefore).toEqual(daysAgo(45));
    expect(c.inactiveBefore).toEqual(daysAgo(90));
    expect(c.abandonedBefore).toEqual(new Date(now.getTime() - 3 * 3_600_000));
    expect(c.frequentMinOrders).toBe(3);
    expect(c.highValueMinSpend).toBe(10000);
  });

  it('never lets at-risk overlap inactive', () => {
    const c = segmentCutoffs(
      { ...rule, atRiskAfterDays: 120, inactiveAfterDays: 90 },
      now,
    );
    // atRisk window is [inactiveBefore, atRiskBefore): empty when equal.
    expect(c.atRiskBefore).toEqual(c.inactiveBefore);
  });
});

describe('tagName', () => {
  it('trims, collapses spaces and keys by lower case', () => {
    expect(tagName('  Corporate   Client ')).toEqual({
      name: 'Corporate Client',
      key: 'corporate client',
    });
    expect(tagName('VIP')?.key).toBe(tagName('vip')?.key);
  });

  it('refuses empty and over-long names', () => {
    expect(tagName('   ')).toBeNull();
    expect(tagName('x'.repeat(41))).toBeNull();
    expect(tagName('x'.repeat(40))?.name).toHaveLength(40);
  });
});

describe('isSegment', () => {
  it('accepts only known keys', () => {
    expect(isSegment('high_value')).toBe(true);
    expect(isSegment('vip')).toBe(false);
    expect(isSegment(undefined)).toBe(false);
  });
});
