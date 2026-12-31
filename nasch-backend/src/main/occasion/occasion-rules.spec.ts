import {
  dueOccasion,
  occasionDate,
  spokenDate,
  validDay,
} from './occasion-rules';

const r = (month: number, day: number, lastSentYear: number | null = null) => ({
  month,
  day,
  daysBefore: 5,
  lastSentYear,
});

describe('occasion rules (D-100)', () => {
  it('accepts days that exist in some year', () => {
    expect(validDay(2, 29)).toBe(true);
    expect(validDay(4, 31)).toBe(false);
    expect(validDay(13, 1)).toBe(false);
    expect(validDay(1, 0)).toBe(false);
  });

  it('moves 29 February to the 28th off leap years', () => {
    expect(occasionDate(2, 29, 2027)).toBe('2027-02-28');
    expect(occasionDate(2, 29, 2028)).toBe('2028-02-29');
  });

  it('is due from daysBefore ahead until the day before', () => {
    expect(dueOccasion(r(3, 10), '2027-03-04')).toBeNull();
    expect(dueOccasion(r(3, 10), '2027-03-05')).toEqual({
      year: 2027,
      date: '2027-03-10',
      daysLeft: 5,
    });
    expect(dueOccasion(r(3, 10), '2027-03-09')?.daysLeft).toBe(1);
    expect(dueOccasion(r(3, 10), '2027-03-10')).toBeNull();
  });

  it('is sent once per occasion year', () => {
    expect(dueOccasion(r(3, 10, 2027), '2027-03-06')).toBeNull();
    expect(dueOccasion(r(3, 10, 2026), '2027-03-06')?.year).toBe(2027);
  });

  it('reminds of an early-January occasion in late December', () => {
    expect(dueOccasion(r(1, 2), '2026-12-29')).toEqual({
      year: 2027,
      date: '2027-01-02',
      daysLeft: 4,
    });
    expect(dueOccasion(r(1, 2, 2027), '2026-12-30')).toBeNull();
  });

  it('says the date in words', () => {
    expect(spokenDate('2027-01-02')).toBe('Saturday 2 January');
  });
});
