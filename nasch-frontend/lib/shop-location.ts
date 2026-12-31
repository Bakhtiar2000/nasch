import { parseOpeningHours, type HoursGroup } from "./opening-hours";

/** The shop customers can visit (D-87), from the public settings. */
export interface ShopLocation {
  streetAddress: string;
  city: string;
  postalCode: string | null;
  /** Null when not set (or not readable): no hours are shown or claimed. */
  hours: HoursGroup[] | null;
  mapUrl: string | null;
}

const text = (r: Record<string, unknown>, k: string) => {
  const v = r[k];
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

/** The shop, or null until staff set at least its street address and city. */
export function shopLocation(r: Record<string, unknown>): ShopLocation | null {
  const streetAddress = text(r, "store.streetAddress");
  const city = text(r, "store.city");
  if (!streetAddress || !city) return null;
  const map = text(r, "store.mapUrl");
  return {
    streetAddress,
    city,
    postalCode: text(r, "store.postalCode"),
    hours: parseOpeningHours(text(r, "store.openingHours")),
    mapUrl: map && /^https:\/\//i.test(map) ? map : null,
  };
}
