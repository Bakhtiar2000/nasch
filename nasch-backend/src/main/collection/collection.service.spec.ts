import { isLive } from './collection.service';

describe('isLive', () => {
  const now = new Date('2027-02-10T00:00:00Z');
  const day = (d: string) => new Date(d);
  it('needs active and inside the window', () => {
    expect(isLive({ isActive: true, startsAt: null, endsAt: null }, now)).toBe(
      true,
    );
    expect(isLive({ isActive: false, startsAt: null, endsAt: null }, now)).toBe(
      false,
    );
    expect(
      isLive(
        { isActive: true, startsAt: day('2027-02-11'), endsAt: null },
        now,
      ),
    ).toBe(false);
    expect(
      isLive(
        {
          isActive: true,
          startsAt: day('2027-02-01'),
          endsAt: day('2027-02-09'),
        },
        now,
      ),
    ).toBe(false);
    expect(
      isLive(
        {
          isActive: true,
          startsAt: day('2027-02-01'),
          endsAt: day('2027-02-14'),
        },
        now,
      ),
    ).toBe(true);
  });
});
