import type { BlockKind } from 'src/generated/prisma';
import { localBdPhone } from 'src/common/bd-phone';
import { addressKey } from 'src/main/order/order-duplicates';

/**
 * Blocklist (M-59, D-92): the keys checkout compares, built one way only.
 * A phone is its E.164 form; an address is the duplicate check's key (thana
 * + street, case and punctuation ignored, D-61); a browser is the analytics
 * visitor key (an HMAC, never shown to staff).
 */
export interface Contact {
  phone: string;
  thanaId: string;
  line1: string;
  visitorKey: string | null;
}

export interface BlockKey {
  kind: BlockKind;
  key: string;
}

/** Every key a contact can be blocked by (no browser key: no browser entry). */
export function contactKeys(c: Contact): BlockKey[] {
  const keys: BlockKey[] = [
    { kind: 'PHONE', key: c.phone },
    { kind: 'ADDRESS', key: addressKey(c.thanaId, c.line1) },
  ];
  if (c.visitorKey) keys.push({ kind: 'DEVICE', key: c.visitorKey });
  return keys;
}

/** What staff read for an entry. */
export function blockLabel(
  kind: BlockKind,
  c: Contact & { orderNumber?: string; thanaName?: string },
): string {
  switch (kind) {
    case 'PHONE':
      return localBdPhone(c.phone);
    case 'ADDRESS':
      return c.thanaName ? `${c.line1.trim()}, ${c.thanaName}` : c.line1.trim();
    case 'DEVICE':
      return c.orderNumber
        ? `The browser that placed ${c.orderNumber}`
        : 'A browser';
  }
}

/** What a blocked shopper reads: no hint of which detail matched. */
export const BLOCKED_MESSAGE =
  'We cannot take a cash-on-delivery order with these details. Please call us to place it.';
