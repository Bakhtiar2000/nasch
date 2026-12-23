import {
  addDays,
  dhakaDate,
  dhakaHour,
  isIsoDate,
} from 'src/common/dhaka-time';
import {
  checkDate,
  earliestDate,
  selectableDates,
  type DateRules,
} from './delivery-rules';

// 2026-12-22 10:00 in Dhaka = 04:00 UTC.
const morning = new Date('2026-12-22T04:00:00Z');
// 2026-12-22 18:30 in Dhaka = 12:30 UTC.
const evening = new Date('2026-12-22T12:30:00Z');
const rules = (over: Partial<DateRules> = {}): DateRules => ({
  leadTimeHours: 24,
  cutoffHour: 16,
  maxDaysAhead: 14,
  blackout: new Set(),
  ...over,
});

describe('dhaka time', () => {
  it('uses the Dhaka calendar, not UTC', () => {
    // 23:30 UTC on the 21st is already the 22nd in Dhaka.
    expect(dhakaDate(new Date('2026-12-21T23:30:00Z'))).toBe('2026-12-22');
    expect(dhakaHour(morning)).toBe(10);
  });
  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('accepts only real calendar dates', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('22-12-2026')).toBe(false);
  });
});

describe('earliestDate', () => {
  it('is tomorrow for a 24 h lead before the cut-off', () => {
    expect(earliestDate(morning, rules())).toBe('2026-12-23');
  });
  it('moves a day after the cut-off', () => {
    expect(earliestDate(evening, rules())).toBe('2026-12-24');
  });
  it('rounds part days up and never offers today', () => {
    expect(earliestDate(morning, rules({ leadTimeHours: 30 }))).toBe(
      '2026-12-24',
    );
    expect(earliestDate(morning, rules({ leadTimeHours: 0 }))).toBe(
      '2026-12-23',
    );
  });
  it('skips blackout days', () => {
    const blackout = new Set(['2026-12-23', '2026-12-24']);
    expect(earliestDate(morning, rules({ blackout }))).toBe('2026-12-25');
  });
});

describe('selectableDates / checkDate', () => {
  it('lists the window without blackouts', () => {
    const d = selectableDates(
      morning,
      rules({ maxDaysAhead: 4, blackout: new Set(['2026-12-24']) }),
    );
    expect(d).toEqual(['2026-12-23', '2026-12-25', '2026-12-26']);
  });
  it('refuses too soon, too far and closed days', () => {
    const r = rules({ maxDaysAhead: 4, blackout: new Set(['2026-12-25']) });
    expect(checkDate('2026-12-22', morning, r)).toBe('TOO_SOON');
    expect(checkDate('2026-12-27', morning, r)).toBe('TOO_FAR');
    expect(checkDate('2026-12-25', morning, r)).toBe('BLACKOUT');
    expect(checkDate('2026-12-23', morning, r)).toBeNull();
  });
});
