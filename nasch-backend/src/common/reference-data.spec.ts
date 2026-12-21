import { BANGLADESH, SeedDivision } from './reference-data';

/**
 * These assertions exist because a mistake in reference data does not announce
 * itself. A duplicated thana name inside a district violates the `@@unique`
 * and aborts the seed halfway, leaving a half-populated country; a missing
 * division just means a customer in Sylhet cannot choose their address, and
 * nobody finds out until one tries to check out.
 *
 * The seed's *write* path cannot be exercised here — the generated Prisma
 * client has its schema baked in at generate time, so there is no way to point
 * it at a scratch schema and let it write. What is testable is the data, and
 * that is where the typos live.
 */

const allThanas = (division: SeedDivision) =>
  division.districts.flatMap((d) => d.thanas);

describe('Bangladesh reference data', () => {
  it('uses the correct ISO 3166-1 code', () => {
    // The development database has `BN`, which is Brunei. Nothing reads the
    // column today, so it has done no harm — it would the moment anything did.
    expect(BANGLADESH.code).toBe('BD');
  });

  it('has all eight divisions', () => {
    expect(BANGLADESH.divisions).toHaveLength(8);
    expect(BANGLADESH.divisions.map((d) => d.name).sort()).toEqual([
      'Barishal',
      'Chattogram',
      'Dhaka',
      'Khulna',
      'Mymensingh',
      'Rajshahi',
      'Rangpur',
      'Sylhet',
    ]);
  });

  it('names every division exactly once', () => {
    // `@@unique([countryId, name])` — a duplicate aborts the seed part-way
    // through, leaving the country half-populated.
    const names = BANGLADESH.divisions.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('gives every division at least one district', () => {
    for (const division of BANGLADESH.divisions) {
      expect(division.districts.length).toBeGreaterThan(0);
    }
  });

  it('gives every district at least one thana', () => {
    // An address is keyed on a thana, so a district with none is a place
    // nobody can order from.
    for (const division of BANGLADESH.divisions) {
      for (const district of division.districts) {
        expect(district.thanas.length).toBeGreaterThan(0);
      }
    }
  });

  it('never repeats a thana name inside one district', () => {
    // `@@unique([districtId, name])`. Note that repeating a name across
    // *different* districts is fine and does happen — "Kotwali" is the
    // headquarters thana of several districts, which is why this checks
    // per-district rather than globally.
    for (const division of BANGLADESH.divisions) {
      for (const district of division.districts) {
        expect(new Set(district.thanas).size).toBe(district.thanas.length);
      }
    }
  });

  it('trims cleanly — no stray whitespace to become part of a name', () => {
    const every = [
      BANGLADESH.name,
      ...BANGLADESH.divisions.map((d) => d.name),
      ...BANGLADESH.divisions.flatMap((d) => d.districts.map((x) => x.name)),
      ...BANGLADESH.divisions.flatMap(allThanas),
    ];
    for (const name of every) {
      expect(name).toBe(name.trim());
      expect(name.length).toBeGreaterThan(0);
    }
  });

  it('can place an order in Dhaka out of the box', () => {
    // The smoke test for the whole point of the seed.
    const dhaka = BANGLADESH.divisions.find((d) => d.name === 'Dhaka');
    expect(dhaka).toBeDefined();
    expect(allThanas(dhaka as SeedDivision).length).toBeGreaterThanOrEqual(5);
  });
});

/** The whole country since Module 05, from a published dataset. */
describe('the full location list', () => {
  const districts = BANGLADESH.divisions.flatMap((d) => d.districts);
  const thanas = districts.flatMap((d) => d.thanas);
  const district = (name: string) => districts.find((d) => d.name === name)!;

  it('has all 64 districts, each named once', () => {
    expect(districts).toHaveLength(64);
    expect(new Set(districts.map((d) => d.name)).size).toBe(64);
  });

  it('has every upazila, plus the headquarters cities’ thanas', () => {
    // 494 upazilas, and city thanas less the names that are both
    // (Dhaka's metropolitan thanas since 2026-10-10).
    expect(thanas.length).toBeGreaterThan(540);
    expect(thanas.length).toBeLessThan(580);
  });

  it('uses the current official spellings, so the seed does not write a second place', () => {
    const names = [
      ...BANGLADESH.divisions.map((d) => d.name),
      ...districts.map((d) => d.name),
    ];
    for (const old of [
      'Chattagram',
      'Chittagong',
      'Barisal',
      'Comilla',
      'Coxsbazar',
    ]) {
      expect(names).not.toContain(old);
    }
    expect(names).toEqual(expect.arrayContaining(['Cumilla', "Cox's Bazar"]));
  });

  it('keeps Dhaka city’s thanas beside Dhaka district’s upazilas', () => {
    expect(district('Dhaka').thanas).toEqual(
      expect.arrayContaining(['Gulshan', 'Badda', 'Savar', 'Keraniganj']),
    );
  });

  it("has every Dhaka Metropolitan thana a shopper names, and Narayanganj's city thanas", () => {
    expect(district('Dhaka').thanas).toEqual(
      expect.arrayContaining([
        'Tejgaon',
        'Dakshinkhan',
        'Khilgaon',
        'Motijheel',
        'Mohammadpur',
        'Uttarkhan',
      ]),
    );
    expect(district('Narayanganj').thanas).toEqual(
      expect.arrayContaining(['Fatullah', 'Siddhirganj', 'Narayanganj Sadar']),
    );
  });

  it('lists a name that is both a city thana and an upazila once', () => {
    const mymensingh = district('Mymensingh').thanas;
    expect(mymensingh.filter((t) => t === 'Muktagacha')).toHaveLength(1);
  });

  it('places a district in its own division', () => {
    const divisionOf = (name: string) =>
      BANGLADESH.divisions.find((d) => d.districts.some((x) => x.name === name))
        ?.name;
    expect(divisionOf('Cumilla')).toBe('Chattogram');
    expect(divisionOf('Gazipur')).toBe('Dhaka');
    expect(divisionOf('Bogura')).toBe('Rajshahi');
    expect(divisionOf('Netrokona')).toBe('Mymensingh');
  });
});
