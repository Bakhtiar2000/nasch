import { Prisma } from 'src/generated/prisma';
import {
  SECRET_PLACEHOLDER,
  auditJson,
  changedFields,
  isSecretKey,
  scrubAuditValue,
} from './audit-values';

describe('audit values (Module 19)', () => {
  it.each([
    'password',
    'storePassword',
    'smtpPassword',
    'store_passwd',
    'refreshToken',
    'guestToken',
    'appSecret',
    'passwordHash',
    'privateKey',
    'apiKey',
    'authorization',
    'otp',
    'otpCode',
  ])('treats %s as a secret', (key) => {
    expect(isSecretKey(key)).toBe(true);
  });

  it.each(['price', 'status', 'logoKey', 'storeId', 'footprint', 'email'])(
    'keeps %s',
    (key) => {
      expect(isSecretKey(key)).toBe(false);
    },
  );

  it('replaces a secret at any depth, so the entry still says it changed', () => {
    expect(
      scrubAuditValue({
        storeId: 'shop',
        nested: { smtpPassword: 'hunter2', list: [{ token: 't' }] },
      }),
    ).toEqual({
      storeId: 'shop',
      nested: {
        smtpPassword: SECRET_PLACEHOLDER,
        list: [{ token: SECRET_PLACEHOLDER }],
      },
    });
  });

  it('stores Decimals and Dates as their strings', () => {
    expect(
      scrubAuditValue({
        price: new Prisma.Decimal('1200.50'),
        at: new Date('2026-10-04T00:00:00Z'),
      }),
    ).toEqual({ price: '1200.5', at: '2026-10-04T00:00:00.000Z' });
  });

  it('cuts a long string and refuses an entry too large to keep whole', () => {
    const long = 'x'.repeat(5_000);
    expect((scrubAuditValue(long) as string).length).toBeLessThan(1_100);
    const big = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`field${i}`, long]),
    );
    expect(auditJson(big)).toEqual({
      truncated: true,
      fields: Object.keys(big),
    });
  });

  it('stores nothing for an empty record', () => {
    expect(auditJson({})).toBeNull();
    expect(auditJson(null)).toBeNull();
  });

  describe('changedFields', () => {
    it('keeps only the fields that moved', () => {
      expect(
        changedFields(
          { storeName: 'A', tagline: 'same', contactEmail: null },
          { storeName: 'B', tagline: 'same', contactEmail: 'a@b.co' },
        ),
      ).toEqual({
        oldValues: { storeName: 'A', contactEmail: null },
        newValues: { storeName: 'B', contactEmail: 'a@b.co' },
      });
    });

    it('compares money as money: 1200 and 1200.00 are the same price', () => {
      expect(
        changedFields(
          { freeDeliveryThreshold: new Prisma.Decimal('1200.00') },
          { freeDeliveryThreshold: 1200 },
        ).newValues,
      ).toEqual({});
    });

    it('ignores fields not being set, and limits itself to the keys asked about', () => {
      expect(
        changedFields({ a: 1, b: 2 }, { a: undefined, b: 3, c: 4 }, ['a', 'b']),
      ).toEqual({ oldValues: { b: 2 }, newValues: { b: 3 } });
    });
  });
});
