import type { QuestionStatus } from 'src/generated/prisma';

/** D-90: what a question and an answer may be. Plain text, shown as text. */
export const QUESTION_MIN = 10;
export const QUESTION_MAX = 500;
export const ANSWER_MAX = 2000;

/**
 * A customer may have this many questions waiting for an answer at once,
 * across all products: enough for real questions, too few for spam.
 */
export const MAX_OPEN_QUESTIONS = 5;

/** The answered entries a product page shows (there is no paging). */
export const PUBLIC_LIMIT = 30;

/** Which way staff may move a question. Answering again edits the answer. */
export const QUESTION_MOVES: Record<
  QuestionStatus,
  readonly ('ANSWERED' | 'HIDDEN')[]
> = {
  PENDING: ['ANSWERED', 'HIDDEN'],
  ANSWERED: ['ANSWERED', 'HIDDEN'],
  HIDDEN: ['ANSWERED'],
};

export const canMove = (from: QuestionStatus, to: 'ANSWERED' | 'HIDDEN') =>
  QUESTION_MOVES[from].includes(to);

/**
 * Entries staff wrote (the product's own FAQ: allergens, storage) first, then
 * customers' questions, most recently answered first. Stable.
 */
export function publicOrder<
  T extends { userId: string | null; answeredAt: Date | null },
>(rows: T[]): T[] {
  const at = (r: T) => r.answeredAt?.getTime() ?? 0;
  return [...rows].sort((a, b) => {
    const staff = Number(a.userId !== null) - Number(b.userId !== null);
    return staff !== 0 ? staff : at(b) - at(a);
  });
}
