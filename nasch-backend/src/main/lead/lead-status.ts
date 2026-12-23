import type { LeadStatus } from 'src/generated/prisma';

/**
 * Where a lead may go by hand. CONVERTED is reached only by linking the order
 * it became (`convert`), never chosen from a list; LOST can be reopened.
 */
export const LEAD_FLOW: Record<LeadStatus, readonly LeadStatus[]> = {
  NEW: ['CONTACTED', 'QUALIFIED', 'LOST'],
  CONTACTED: ['QUALIFIED', 'LOST'],
  QUALIFIED: ['CONTACTED', 'LOST'],
  LOST: ['CONTACTED'],
  CONVERTED: [],
};

export const canMove = (from: LeadStatus, to: LeadStatus) =>
  LEAD_FLOW[from].includes(to);

/** A lead still being worked. */
export const OPEN: readonly LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED'];
export const isOpen = (s: LeadStatus) => OPEN.includes(s);

/** Orders a lead can be said to have become: placed, not refused or cancelled. */
export const CONVERTIBLE_ORDER = (status: string) =>
  status !== 'CANCELLED' && status !== 'REJECTED';

/** A follow-up date in the past on a lead still open. */
export const isOverdue = (
  lead: { status: LeadStatus; nextFollowUpAt: Date | null },
  now: Date,
) => isOpen(lead.status) && !!lead.nextFollowUpAt && lead.nextFollowUpAt < now;

export const leadRef = (n: number) => `L-${n}`;

/** "L-1042", "l1042" or "1042" → 1042. */
export function parseLeadRef(q: string): number | null {
  const m = /^l?-?(\d{1,9})$/i.exec(q.trim());
  return m ? Number(m[1]) : null;
}
