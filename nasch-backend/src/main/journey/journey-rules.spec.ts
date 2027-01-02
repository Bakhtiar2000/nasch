import { firstName, nextOccasion, stageOf } from './journey-rules';

describe('journey rules (D-117)', () => {
  it('names the stage a customer would use', () => {
    expect(stageOf('PENDING', false)).toBe('placed');
    expect(stageOf('CONFIRMED', false)).toBe('placed');
    expect(stageOf('PREPARING', false)).toBe('preparing');
    expect(stageOf('READY_TO_SHIP', false)).toBe('preparing');
    expect(stageOf('SHIPPED', false)).toBe('onTheWay');
    expect(stageOf('OUT_FOR_DELIVERY', false)).toBe('onTheWay');
  });

  it('says nothing about a held, finished or returned order', () => {
    expect(stageOf('CONFIRMED', true)).toBeNull();
    expect(stageOf('DELIVERED', false)).toBeNull();
    expect(stageOf('CANCELLED', false)).toBeNull();
    expect(stageOf('RETURN_REQUESTED', false)).toBeNull();
  });

  it('takes the first word of a name', () => {
    expect(firstName('  Ayesha  Rahman ')).toBe('Ayesha');
    expect(firstName('')).toBeNull();
    expect(firstName(null)).toBeNull();
    expect(firstName('x'.repeat(50))).toHaveLength(30);
  });

  describe('the next occasion', () => {
    const o = (id: string, month: number, day: number) => ({
      id,
      label: id,
      month,
      day,
    });

    it('finds the nearest within a week, the day itself included', () => {
      expect(
        nextOccasion(
          [o('far', 3, 1), o('soon', 1, 5), o('sooner', 1, 3)],
          '2027-01-02',
        ),
      ).toEqual({ key: 'sooner:2027', label: 'sooner', days: 1 });
      expect(nextOccasion([o('today', 1, 2)], '2027-01-02')?.days).toBe(0);
    });

    it('ignores one more than a week away or already past', () => {
      expect(nextOccasion([o('a', 1, 10)], '2027-01-02')).toBeNull();
      expect(nextOccasion([o('b', 1, 1)], '2027-01-02')).toBeNull();
    });

    it('looks into next year at the turn of the year', () => {
      expect(nextOccasion([o('ny', 1, 2)], '2026-12-29')).toEqual({
        key: 'ny:2027',
        label: 'ny',
        days: 4,
      });
    });

    it('puts 29 February on the 28th off leap years', () => {
      expect(nextOccasion([o('leap', 2, 29)], '2027-02-25')?.days).toBe(3);
    });
  });
});
