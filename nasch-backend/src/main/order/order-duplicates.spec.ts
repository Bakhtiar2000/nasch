import {
  addressKey,
  basketSignature,
  duplicateOf,
  type DuplicateCandidate,
} from './order-duplicates';

const at = (min: number) => new Date(Date.UTC(2026, 11, 23, 10, min));
const order = (
  n: string,
  min: number,
  over: Partial<DuplicateCandidate> = {},
): DuplicateCandidate => ({
  orderNumber: n,
  placedAt: at(min),
  thanaId: 'gulshan',
  line1: 'House 12, Road 5',
  lines: [
    { variantId: 'v-truffle', quantity: 2 },
    { variantId: 'v-cake', quantity: 1 },
  ],
  ...over,
});

describe('duplicate orders (D-61)', () => {
  it('compares baskets whatever the line order or split', () => {
    expect(
      basketSignature([
        { variantId: 'b', quantity: 1 },
        { variantId: 'a', quantity: 1 },
        { variantId: 'a', quantity: 1 },
      ]),
    ).toBe('a:2|b:1');
  });

  it('treats spacing, case and punctuation as the same address', () => {
    expect(addressKey('t', 'House 12, Road-5 ')).toBe(
      addressKey('t', 'house 12 road 5'),
    );
    expect(addressKey('t', 'বাড়ি ১২, রোড ৫')).toBe(
      addressKey('t', 'বাড়ি ১২ রোড ৫'),
    );
    expect(addressKey('t', 'House 12')).not.toBe(addressKey('u', 'House 12'));
  });

  it('finds the most recent same order inside the window', () => {
    const now = order('NSC-3', 30);
    const found = duplicateOf(
      now,
      [order('NSC-1', 5), order('NSC-2', 20, { line1: 'house 12 road 5' })],
      30,
    );
    expect(found?.orderNumber).toBe('NSC-2');
  });

  it('lets a different basket, address, time or itself through', () => {
    const now = order('NSC-9', 30);
    for (const other of [
      order('NSC-1', 25, { lines: [{ variantId: 'v-truffle', quantity: 3 }] }),
      order('NSC-2', 25, { thanaId: 'banani' }),
      order('NSC-3', 25, { line1: 'House 14, Road 5' }),
      order('NSC-4', -1), // 31 minutes before
      order('NSC-9', 30),
    ])
      expect(duplicateOf(now, [other], 30)).toBeNull();
  });

  it('is off at zero minutes', () => {
    expect(duplicateOf(order('NSC-2', 30), [order('NSC-1', 29)], 0)).toBeNull();
  });
});
