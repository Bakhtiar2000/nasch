import { rawKeptFrom } from './analytics-retention';

describe('rawKeptFrom', () => {
  it('counts back 13 calendar months in Dhaka time', () => {
    expect(rawKeptFrom(new Date('2027-12-23T10:00:00Z'))).toBe('2026-11-23');
    // 20:00 UTC on 31 Dec is already 1 Jan in Dhaka.
    expect(rawKeptFrom(new Date('2027-12-31T20:00:00Z'))).toBe('2026-12-01');
  });

  it('clamps to the end of a shorter month', () => {
    expect(rawKeptFrom(new Date('2028-03-31T06:00:00Z'))).toBe('2027-02-28');
    expect(rawKeptFrom(new Date('2029-03-31T06:00:00Z'))).toBe('2028-02-29');
  });
});
