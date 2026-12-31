import { money, type MoneyInput } from 'src/utils/money';

/**
 * Order risk score (M-58, D-91). Cash-on-delivery fraud here is mostly
 * fake or prank orders and parcels refused at the door, each costing the
 * courier fee both ways and the stock's shelf life. The score adds up plain
 * signals a person would check, each with its reason, so staff see *why*;
 * an order at or above the owner's threshold is held for a call. It never
 * refuses an order and the customer is never told.
 *
 * Online-paid orders are not scored: the gateway settles them (CLAUDE.md),
 * and an unpaid one expires on its own.
 */

export interface RiskHistory {
  /** Delivered orders to this phone. */
  delivered: number;
  /** Orders to this phone that came back with a failed or refused delivery. */
  failedDeliveries: number;
  /** Orders to this phone staff rejected. */
  rejected: number;
  /** Other open orders from this phone in the last 24 hours. */
  openRecent: number;
}

export interface RiskSignals {
  history: RiskHistory;
  /** Distinct phone numbers this browser ordered with in the last 7 days, this order included. */
  phonesOnDevice: number;
  total: MoneyInput;
  customerName: string;
  line1: string;
  maxLineQuantity: number;
  signedIn: boolean;
}

export interface RiskReason {
  points: number;
  text: string;
}

export interface RiskAssessment {
  score: number;
  level: RiskLevel;
  reasons: RiskReason[];
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export const RISK_LEVELS: { level: RiskLevel; from: number }[] = [
  { level: 'HIGH', from: 50 },
  { level: 'MEDIUM', from: 20 },
  { level: 'LOW', from: 0 },
];

export const riskLevel = (score: number): RiskLevel =>
  RISK_LEVELS.find((l) => score >= l.from)!.level;

const TEST_WORDS = /\b(test|testing|asdf|qwerty|fake|dummy|xxx+)\b/i;
const LETTERS = /\p{L}/gu;

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
const taka = (v: MoneyInput) =>
  '৳' +
  new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(
    money(v).toNumber(),
  );

/** A name with fewer than 3 letters, or a test word. */
export const nameLooksMadeUp = (name: string) =>
  (name.match(LETTERS)?.length ?? 0) < 3 || TEST_WORDS.test(name);

/** A street line a courier could not find: under 10 letters and digits, or a test word. */
export const addressLooksIncomplete = (line1: string) =>
  line1.replace(/[^\p{L}\p{N}]/gu, '').length < 10 || TEST_WORDS.test(line1);

/**
 * Score 0–100 with the reasons that make it up (largest first). `highValue`
 * is the order total from which a first cash order counts as large.
 */
export function assessRisk(
  s: RiskSignals,
  highValue: MoneyInput,
): RiskAssessment {
  const reasons: RiskReason[] = [];
  const add = (points: number, text: string) => reasons.push({ points, text });
  const h = s.history;

  if (h.failedDeliveries > 0)
    add(
      Math.min(70, 35 * h.failedDeliveries),
      `${plural(h.failedDeliveries, 'refused or failed delivery', 'refused or failed deliveries')} to this phone before`,
    );
  if (h.rejected > 0)
    add(
      Math.min(60, 30 * h.rejected),
      `${plural(h.rejected, 'earlier order')} from this phone rejected by staff`,
    );
  if (h.openRecent >= 2)
    add(
      15,
      `${plural(h.openRecent, 'other open order')} from this phone in the last 24 hours`,
    );
  if (s.phonesOnDevice >= 3)
    add(
      25,
      `This browser ordered with ${s.phonesOnDevice} phone numbers this week`,
    );
  if (h.delivered === 0 && money(s.total).gte(money(highValue)))
    add(20, `First order to this phone, ${taka(s.total)} cash on delivery`);
  if (s.maxLineQuantity >= 10) add(10, `${s.maxLineQuantity} of one item`);
  if (nameLooksMadeUp(s.customerName)) add(15, 'The name looks made up');
  if (addressLooksIncomplete(s.line1))
    add(15, 'The street address looks incomplete');
  if (!s.signedIn) add(5, 'Guest checkout');
  if (h.delivered > 0)
    add(
      -Math.min(30, 10 * h.delivered),
      `${plural(h.delivered, 'delivered order')} to this phone`,
    );

  const raw = reasons.reduce((n, r) => n + r.points, 0);
  const score = Math.max(0, Math.min(100, raw));
  reasons.sort((a, b) => b.points - a.points);
  return { score, level: riskLevel(score), reasons };
}

/** The hold note staff read on the order and its timeline. */
export const riskHoldReason = (a: RiskAssessment) =>
  `Risk check: score ${a.score}. ${a.reasons
    .filter((r) => r.points > 0)
    .slice(0, 3)
    .map((r) => r.text)
    .join('; ')}. Call the customer before confirming.`;
