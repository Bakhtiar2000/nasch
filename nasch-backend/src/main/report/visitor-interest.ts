/**
 * How interested a visitor looks (D-114). Plain rules, shown beside the list,
 * so staff can tell why someone is "hot" and argue with it. The SQL in
 * `report.repository.ts` applies the same thresholds; `interestLevel` is the
 * readable statement of them, and its spec is what pins them.
 */

export const INTEREST_LEVELS = ['HOT', 'WARM', 'ORDERED', 'BROWSING'] as const;
export type InterestLevel = (typeof INTEREST_LEVELS)[number];

export const WARM = {
  /** Different products looked at in the period. */
  products: 3,
  /** Visits (sessions) in the period. */
  sessions: 2,
  /** Seconds with the shop on screen in the period. */
  seconds: 120,
} as const;

export interface Activity {
  orders: number;
  checkouts: number;
  basketAdds: number;
  wishlistAdds: number;
  productsViewed: number;
  sessions: number;
  engagedSeconds: number;
  /** Seen before the period began. */
  returning: boolean;
}

export function interestLevel(a: Activity): InterestLevel {
  if (a.orders > 0) return 'ORDERED';
  if (a.checkouts > 0 || a.basketAdds > 0) return 'HOT';
  if (
    a.productsViewed >= WARM.products ||
    a.sessions >= WARM.sessions ||
    a.wishlistAdds > 0 ||
    a.engagedSeconds >= WARM.seconds ||
    a.returning
  )
    return 'WARM';
  return 'BROWSING';
}

/**
 * Who a row is, for the API: `u_<account id>`, `o_<order id>` for a guest
 * known by an order (all their orders' browsers, by the order's phone), or
 * `v_<visitor key>` for a browser nobody has named yet. Never a phone number
 * or email, so the id can sit in an address without leaking anything.
 */
export const PERSON_ID = /^(u_[0-9a-f-]{36}|o_[0-9a-f-]{36}|v_[0-9a-f]{32})$/;

export type Person =
  | { kind: 'account'; userId: string }
  | { kind: 'guest'; orderId: string }
  | { kind: 'browser'; visitorKey: string };

export function parsePerson(id: string): Person | null {
  if (!PERSON_ID.test(id)) return null;
  const rest = id.slice(2);
  if (id.startsWith('u_')) return { kind: 'account', userId: rest };
  if (id.startsWith('o_')) return { kind: 'guest', orderId: rest };
  return { kind: 'browser', visitorKey: rest };
}

export const INTEREST_DEFINITIONS = {
  level: `Hot: added to the basket or started checkout without ordering. Warm: looked at ${WARM.products} or more products, came ${WARM.sessions} or more times, saved to the wishlist, spent ${WARM.seconds / 60} minutes or more on the shop, or had visited before the period. Ordered: placed an order in the period. Browsing: the rest.`,
  who: 'A signed-in customer, or a guest known by an order placed from that browser. A browser is linked when its owner signs in or orders; a customer with a phone and a computer shows once. Unknown visitors show by browser.',
  returning:
    'Visitors seen before the period began (within the 13 months of visit data kept).',
  engaged:
    'Time with a shop page on screen. A page left open in a hidden tab does not count.',
  optOut:
    'Browsers with Global Privacy Control or Do Not Track, and crawlers, are never recorded.',
  viewers:
    'Different browsers that opened the product page in the period (a person on two devices counts twice).',
  addedToBasket:
    'Of all browsers, how many added the product to the basket in the period.',
  viewerBuyers:
    'Browsers that opened the product page and placed an order containing it in the period. Orders placed by phone through the console have no browser and are not counted here.',
  notBought:
    'Viewers who did not order it in the period: the people the product interested but did not convince.',
  readMost: 'Viewers who scrolled three quarters of the way down the page.',
  averageTime: 'Time on screen on the product page, divided by its views.',
  orders:
    'Orders placed in the period containing the product, not cancelled or refused, from any channel.',
} as const;
