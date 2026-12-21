import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';

/** Bangladesh's postcodes: four digits, e.g. 1212 (Gulshan) or 4000. */
export const BD_POSTCODE = /^\d{4}$/;

export const POSTCODE_MESSAGE =
  'Postal code must be 4 digits, for example 1212';

/**
 * What an address's postal code arrives as, made a string.
 *
 * Stored as text since Module 05: as an integer it could not hold a leading
 * zero or any non-numeric code. A number from an older client is accepted
 * and turned into its digits; a blank value means "none".
 */
export function normalisePostcode(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  }
  return value;
}

/** An optional Bangladeshi postal code on an address DTO. */
export const PostalCode = () =>
  applyDecorators(
    Transform(({ value }) => normalisePostcode(value)),
    IsOptional(),
    Matches(BD_POSTCODE, { message: POSTCODE_MESSAGE }),
  );
