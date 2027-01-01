import { dhakaDateTimeText } from './dhaka-time';

describe('dhakaDateTimeText', () => {
  it('reads a UTC instant in Dhaka time, six hours ahead', () => {
    expect(dhakaDateTimeText(new Date('2027-01-12T08:30:00Z'))).toBe(
      '12 Jan 2027, 14:30',
    );
    // Past midnight in Dhaka while still the day before in UTC.
    expect(dhakaDateTimeText(new Date('2026-12-31T18:05:00Z'))).toBe(
      '1 Jan 2027, 00:05',
    );
  });
});
