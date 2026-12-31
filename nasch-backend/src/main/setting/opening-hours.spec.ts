import { openingHoursProblem } from './opening-hours';

describe('openingHoursProblem (D-87)', () => {
  it('accepts day groups, ranges that wrap the week and midnight closing', () => {
    expect(openingHoursProblem('Sa-Th 10:00-21:00, Fr 15:00-21:00')).toBeNull();
    expect(openingHoursProblem('Mo 09:30-24:00')).toBeNull();
    expect(openingHoursProblem('Mo-Su 00:00-24:00')).toBeNull();
  });

  it('explains a group it cannot read', () => {
    expect(openingHoursProblem('Saturday 10-9')).toMatch(/should look like/);
    expect(openingHoursProblem('Sa-Th 10:00-21:00,')).toMatch(
      /should look like/,
    );
    expect(openingHoursProblem('Sa 25:00-26:00')).toMatch(/should look like/);
  });

  it('refuses a closing time not after the opening one', () => {
    expect(openingHoursProblem('Fr 21:00-15:00')).toMatch(/after opening/);
    expect(openingHoursProblem('Fr 10:00-10:00')).toMatch(/after opening/);
    expect(openingHoursProblem('Fr 24:00-24:00')).toMatch(/00:00 to 24:00/);
  });

  it('allows at most seven groups', () => {
    const eight = Array(8).fill('Mo 10:00-11:00').join(', ');
    expect(openingHoursProblem(eight)).toMatch(/At most 7/);
  });
});
