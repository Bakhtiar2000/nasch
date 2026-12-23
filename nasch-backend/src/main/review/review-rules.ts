import type { ReviewStatus } from 'src/generated/prisma';

/**
 * How a reviewer is shown in public: first name and the initial of the last
 * ("Nadia K."), never the full name, phone or email.
 */
export function publicName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Customer';
  if (parts.length === 1) return parts[0];
  const last = Array.from(parts[parts.length - 1])[0];
  return `${parts[0]} ${last}.`;
}

/** Which way a moderator may move a review. Pending → either; a decision can be reversed. */
export const MODERATION: Record<ReviewStatus, readonly ReviewStatus[]> = {
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['REJECTED'],
  REJECTED: ['APPROVED'],
};

export const canModerate = (from: ReviewStatus, to: ReviewStatus) =>
  MODERATION[from].includes(to);

/** Orders whose goods reached the customer: their reviews are "verified". */
export const RECEIVED_STATUSES = [
  'DELIVERED',
  'RETURN_REQUESTED',
  'RETURNED',
] as const;

/** Star distribution 5→1 from grouped counts. */
export function distribution(
  groups: { rating: number; count: number }[],
): Record<1 | 2 | 3 | 4 | 5, number> {
  const out = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const g of groups)
    if (g.rating >= 1 && g.rating <= 5) out[g.rating as 1] += g.count;
  return out;
}
