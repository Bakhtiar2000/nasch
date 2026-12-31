import {
  REFERRAL_PREFIX,
  codeWithPrefix,
  dhakaMonthStart,
  referralRefusal,
  rewardExpiry,
  rewardOutcome,
} from './referral-rules';

describe('referral rules (D-105)', () => {
  it('makes unambiguous codes', () => {
    for (let i = 0; i < 50; i++)
      expect(codeWithPrefix(REFERRAL_PREFIX)).toMatch(
        /^REF-[A-HJKMNP-Z2-9]{6}$/,
      );
  });

  it('refuses a code when off, on its owner, or after a first order', () => {
    const ok = { enabled: true, own: false, earlierOrders: 0 };
    expect(referralRefusal(ok)).toBeNull();
    expect(referralRefusal({ ...ok, enabled: false })).toBe('OFF');
    expect(referralRefusal({ ...ok, own: true })).toBe('OWN_CODE');
    expect(referralRefusal({ ...ok, earlierOrders: 1 })).toBe(
      'NOT_FIRST_ORDER',
    );
  });

  it('rewards once per referred customer, within the monthly cap', () => {
    const ok = {
      referrerActive: true,
      own: false,
      refereeRewardedBefore: false,
      rewardsThisMonth: 4,
      monthlyCap: 5,
    };
    expect(rewardOutcome(ok)).toBe('REWARDED');
    expect(rewardOutcome({ ...ok, rewardsThisMonth: 5 })).toBe('CAP_REACHED');
    expect(rewardOutcome({ ...ok, refereeRewardedBefore: true })).toBe(
      'ALREADY_REFERRED',
    );
    expect(rewardOutcome({ ...ok, own: true, rewardsThisMonth: 9 })).toBe(
      'SELF_REFERRAL',
    );
    expect(rewardOutcome({ ...ok, referrerActive: false })).toBe(
      'ACCOUNT_CLOSED',
    );
  });

  it('counts months and expiry in Dhaka time', () => {
    // 31 Dec 20:00 UTC is 1 Jan 02:00 in Dhaka.
    const now = new Date('2026-12-31T20:00:00Z');
    expect(dhakaMonthStart(now).toISOString()).toBe('2026-12-31T18:00:00.000Z');
    const { day, endsAt } = rewardExpiry(now);
    expect(day).toBe('2027-04-01');
    expect(endsAt.toISOString()).toBe('2027-04-01T17:59:59.999Z');
  });
});
