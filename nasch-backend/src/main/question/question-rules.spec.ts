import { canMove, publicOrder } from './question-rules';

describe('question rules (D-90)', () => {
  it('lets staff answer, re-answer, hide, and answer a hidden question', () => {
    expect(canMove('PENDING', 'ANSWERED')).toBe(true);
    expect(canMove('PENDING', 'HIDDEN')).toBe(true);
    expect(canMove('ANSWERED', 'ANSWERED')).toBe(true);
    expect(canMove('ANSWERED', 'HIDDEN')).toBe(true);
    expect(canMove('HIDDEN', 'ANSWERED')).toBe(true);
    expect(canMove('HIDDEN', 'HIDDEN')).toBe(false);
  });

  it('puts staff entries first, then the most recently answered', () => {
    const d = (n: number) => new Date(2026, 11, n);
    const rows = [
      { id: 'old', userId: 'u1', answeredAt: d(1) },
      { id: 'faq2', userId: null, answeredAt: d(2) },
      { id: 'new', userId: 'u2', answeredAt: d(9) },
      { id: 'faq1', userId: null, answeredAt: d(5) },
    ];
    expect(publicOrder(rows).map((r) => r.id)).toEqual([
      'faq1',
      'faq2',
      'new',
      'old',
    ]);
  });
});
