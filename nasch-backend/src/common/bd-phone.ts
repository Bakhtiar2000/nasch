import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

/**
 * Bangladesh mobile numbers. One normaliser for the whole system: every phone
 * is stored as E.164 (`+8801XXXXXXXXX`) and compared in that form, so
 * `01712-345678`, `+8801712345678` and `8801712345678` are the same person.
 *
 * Valid: operator prefix 013–019 and 8 more digits (11 digits locally).
 */
const LOCAL = /^01[3-9]\d{8}$/;
export const BD_PHONE_E164 = /^\+8801[3-9]\d{8}$/;
export const PHONE_MESSAGE =
  'Enter a valid Bangladesh mobile number, for example 01712345678';

/** E.164 form, or null when the text is not a Bangladesh mobile number. */
export function normaliseBdPhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let digits = input.replace(/[\s\-().]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('880')) digits = digits.slice(3);
  if (!digits.startsWith('0')) digits = `0${digits}`;
  return LOCAL.test(digits) ? `+88${digits}` : null;
}

/** `+8801712345678` → `01712345678`, for display. */
export function localBdPhone(e164: string): string {
  return e164.startsWith('+88') ? e164.slice(3) : e164;
}

/** A required Bangladesh mobile number on a DTO, normalised to E.164. */
export const BdPhone = () =>
  applyDecorators(
    Transform(
      ({ value }: { value: unknown }) => normaliseBdPhone(value) ?? value,
    ),
    Matches(BD_PHONE_E164, { message: PHONE_MESSAGE }),
  );
