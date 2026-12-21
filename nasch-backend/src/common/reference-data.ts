/**
 * The reference data a clean environment starts with.
 *
 * Kept here rather than inside `prisma/seed.ts` for one practical reason: Jest's
 * `rootDir` is `src`, so a spec beside the seed script would never run — and
 * this is data that badly wants a test. A mistyped division name or a thana
 * listed twice does not fail loudly; it produces a shop where an address cannot
 * be selected, discovered by a customer at checkout.
 *
 * The seed script imports these and does the writing.
 */

import { BANGLADESH_UPAZILAS } from './bangladesh-upazilas';

export type SeedDistrict = { name: string; thanas: string[] };
export type SeedDivision = { name: string; districts: SeedDistrict[] };
export type SeedCountry = {
  name: string;
  code: string;
  divisions: SeedDivision[];
};

/**
 * A city's own thanas, by "division/district". The upazila list is the
 * country's rural and peri-urban administration and has none of these, so a
 * Dhaka address could not otherwise be in Gulshan. Hand-picked, as before
 * Module 05: enough to address the divisional headquarters.
 */
const CITY_THANAS: Record<string, readonly string[]> = {
  // Dhaka Metropolitan Police's thanas (2026-10-10). The city is where most
  // orders go, and it held 5 of its ~50 — a shopper in Tejgaon or Khilgaon
  // could not pick their own area. "Mirpur" and "Uttara" stand for their
  // Model / East / West police thanas, as shoppers name them.
  'Dhaka/Dhaka': [
    'Adabor',
    'Airport',
    'Badda',
    'Banani',
    'Bangshal',
    'Bhashantek',
    'Bhatara',
    'Cantonment',
    'Chawkbazar',
    'Dakshinkhan',
    'Darus Salam',
    'Demra',
    'Dhanmondi',
    'Gendaria',
    'Gulshan',
    'Hatirjheel',
    'Hazaribagh',
    'Jatrabari',
    'Kadamtali',
    'Kafrul',
    'Kalabagan',
    'Kamrangirchar',
    'Khilgaon',
    'Khilkhet',
    'Kotwali',
    'Lalbagh',
    'Mirpur',
    'Mohammadpur',
    'Motijheel',
    'Mugda',
    'New Market',
    'Pallabi',
    'Paltan',
    'Ramna',
    'Rampura',
    'Rupnagar',
    'Sabujbagh',
    'Shah Ali',
    'Shahbagh',
    'Shahjahanpur',
    'Sher-e-Bangla Nagar',
    'Shyampur',
    'Sutrapur',
    'Tejgaon',
    'Tejgaon Industrial Area',
    'Turag',
    'Uttara',
    'Uttarkhan',
    'Vatara',
    'Wari',
  ],
  // Narayanganj city's two police thanas beside its upazilas.
  'Dhaka/Narayanganj': ['Fatullah', 'Siddhirganj'],
  'Chattogram/Chattogram': ['Kotwali', 'Pahartali'],
  'Khulna/Khulna': ['Khalishpur', 'Sonadanga'],
  'Rajshahi/Rajshahi': ['Boalia', 'Motihar'],
  'Sylhet/Sylhet': ['Kotwali', 'Jalalabad'],
  'Barishal/Barishal': ['Kotwali', 'Bandar'],
  'Rangpur/Rangpur': ['Kotwali', 'Mahiganj'],
  'Mymensingh/Mymensingh': ['Kotwali', 'Muktagacha'],
};

/** First occurrence of each name. Not a Set spread: the seed's ts-node target cannot iterate one. */
const unique = (names: readonly string[]) =>
  names.filter((name, i) => names.indexOf(name) === i);
/**
 * Bangladesh: all eight divisions, all 64 districts, every upazila
 * (`bangladesh-upazilas.ts`, from a published dataset rather than typed by
 * hand), plus the headquarters cities' own thanas. A name that is both — such
 * as Muktagacha — appears once.
 */
export const BANGLADESH: SeedCountry = {
  name: 'Bangladesh',
  /**
   * ISO 3166-1 alpha-2.
   *
   * Stated explicitly because the development database currently holds `BN`
   * for Bangladesh, which is Brunei's code. Nothing reads it today, so it has
   * done no harm; it would the moment anything did.
   */
  code: 'BD',
  divisions: BANGLADESH_UPAZILAS.map((division) => ({
    name: division.name,
    districts: division.districts.map((district) => ({
      name: district.name,
      thanas: unique([
        ...(CITY_THANAS[`${division.name}/${district.name}`] ?? []),
        ...district.upazilas,
      ]),
    })),
  })),
};
