import { randomInt } from 'crypto';
import { addDays, dhakaDate, dhakaDayStart } from 'src/common/dhaka-time';

/** M-73 (D-105). A referred order earns its reward this long after delivery. */
export const REWARD_HOLD_DAYS = 3;
/** A reward coupon works for this many days. */
export const REWARD_VALID_DAYS = 90;
export const REFERRAL_PREFIX = 'REF-';
export const REWARD_PREFIX = 'RW-';
/** No 0/O, 1/I/L: the code is read aloud and typed from a text message. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function codeWithPrefix(prefix: string, length = 6): string {
  let out = prefix;
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

export interface ReferralTerms {
  percent: number;
  /** null: no maximum. */
  maxDiscount: number | null;
}

/** The coupon facts a referral code carries today: its row holds none. */
export function referralCoupon(terms: ReferralTerms) {
  return {
    type: 'PERCENT' as const,
    value: terms.percent,
    maxDiscount: terms.maxDiscount,
    minSubtotal: null,
    startsAt: null,
    endsAt: null,
    usageLimit: null,
    // A customer uses any one referral code once (and only on a first order).
    perCustomerLimit: 1,
  };
}

export type ReferralRefusal = 'OFF' | 'OWN_CODE' | 'NOT_FIRST_ORDER';

export const REFERRAL_REFUSAL_MESSAGE: Record<ReferralRefusal, string> = {
  OFF: 'Referral codes are not available right now',
  OWN_CODE: 'You cannot use your own referral code',
  NOT_FIRST_ORDER: 'A referral code is for a first order only',
};

/** Why a referral code may not be used here, or null when it may. */
export function referralRefusal(f: {
  enabled: boolean;
  own: boolean;
  earlierOrders: number;
}): ReferralRefusal | null {
  if (!f.enabled) return 'OFF';
  if (f.own) return 'OWN_CODE';
  if (f.earlierOrders > 0) return 'NOT_FIRST_ORDER';
  return null;
}

export type RewardOutcome =
  | 'REWARDED'
  | 'CAP_REACHED'
  | 'ALREADY_REFERRED'
  | 'SELF_REFERRAL'
  | 'ACCOUNT_CLOSED';

/** What a delivered, kept referred order earns. */
export function rewardOutcome(f: {
  referrerActive: boolean;
  own: boolean;
  refereeRewardedBefore: boolean;
  rewardsThisMonth: number;
  monthlyCap: number;
}): RewardOutcome {
  if (!f.referrerActive) return 'ACCOUNT_CLOSED';
  if (f.own) return 'SELF_REFERRAL';
  if (f.refereeRewardedBefore) return 'ALREADY_REFERRED';
  if (f.rewardsThisMonth >= f.monthlyCap) return 'CAP_REACHED';
  return 'REWARDED';
}

/** The instant the Dhaka calendar month of `now` began. */
export function dhakaMonthStart(now: Date): Date {
  return dhakaDayStart(`${dhakaDate(now).slice(0, 7)}-01`);
}

/** The last Dhaka day a reward made `now` works, and the instant it ends. */
export function rewardExpiry(now: Date): { day: string; endsAt: Date } {
  const day = addDays(dhakaDate(now), REWARD_VALID_DAYS);
  return {
    day,
    endsAt: new Date(dhakaDayStart(addDays(day, 1)).getTime() - 1),
  };
}
