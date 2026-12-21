/**
 * What saving an address means (Xecom D-50). An address an order used is never
 * edited or deleted, so an edit **writes a new row and archives the old one**,
 * and a removal archives. Checkout reuses a row or adds one — never updates.
 * Pure, so the rules are pinned without a database.
 */
export interface AddressFields {
  label: string;
  recipientName: string;
  phone: string;
  thanaId: string;
  area?: string | null;
  line1: string;
  landmark?: string | null;
  postalCode?: string | null;
}

const norm = (v: string | null | undefined) =>
  (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The same place, ignoring case and spacing: used to avoid saving a duplicate. */
export function sameAddress(a: AddressFields, b: AddressFields): boolean {
  return (
    a.thanaId === b.thanaId &&
    norm(a.line1) === norm(b.line1) &&
    norm(a.area) === norm(b.area) &&
    norm(a.postalCode) === norm(b.postalCode) &&
    norm(a.recipientName) === norm(b.recipientName) &&
    a.phone === b.phone
  );
}

/** Does an edit change anything an order would show? */
export function changesAnything(
  current: AddressFields,
  next: AddressFields,
): boolean {
  return (
    !sameAddress(current, next) ||
    norm(current.label) !== norm(next.label) ||
    norm(current.landmark) !== norm(next.landmark)
  );
}
