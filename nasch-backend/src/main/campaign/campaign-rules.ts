import type { CampaignDiscountType } from 'src/generated/prisma';

export type CampaignState = 'OFF' | 'SCHEDULED' | 'RUNNING' | 'ENDED';

/** What shoppers see now. Ended wins over off: an ended campaign is history. */
export function campaignState(
  c: { isActive: boolean; startsAt: Date; endsAt: Date },
  now: Date,
): CampaignState {
  if (c.endsAt <= now) return 'ENDED';
  if (!c.isActive) return 'OFF';
  return c.startsAt <= now ? 'RUNNING' : 'SCHEDULED';
}

export const MAX_DAYS = 92;
const DAY = 86_400_000;

/** Why a campaign's terms cannot be saved, or null. The database checks again. */
export function campaignProblem(
  c: {
    discountType: CampaignDiscountType;
    discountValue: number;
    startsAt: Date;
    endsAt: Date;
  },
  now: Date,
): string | null {
  if (c.discountType === 'PERCENT') {
    if (!Number.isInteger(c.discountValue))
      return 'A percentage is a whole number';
    if (c.discountValue < 1 || c.discountValue > 90)
      return 'A percentage is between 1 and 90';
  } else if (!(c.discountValue > 0)) return 'The amount off must be above 0';
  if (c.endsAt <= c.startsAt) return 'The end must be after the start';
  if (c.endsAt <= now) return 'The end must be in the future';
  if (c.endsAt.getTime() - c.startsAt.getTime() > MAX_DAYS * DAY)
    return `A campaign runs at most ${MAX_DAYS} days`;
  return null;
}
