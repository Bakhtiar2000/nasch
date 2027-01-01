import {
  interestLevel,
  parsePerson,
  WARM,
  type Activity,
} from './visitor-interest';

const none: Activity = {
  orders: 0,
  checkouts: 0,
  basketAdds: 0,
  wishlistAdds: 0,
  productsViewed: 0,
  sessions: 1,
  engagedSeconds: 0,
  returning: false,
};

describe('visitor interest (D-114)', () => {
  it('an order outranks everything', () => {
    expect(interestLevel({ ...none, orders: 1, basketAdds: 3 })).toBe(
      'ORDERED',
    );
  });

  it('a basket or a started checkout without an order is hot', () => {
    expect(interestLevel({ ...none, basketAdds: 1 })).toBe('HOT');
    expect(interestLevel({ ...none, checkouts: 1 })).toBe('HOT');
  });

  it('warm at each threshold, not one below it', () => {
    const at = (a: Partial<Activity>) => interestLevel({ ...none, ...a });
    expect(at({ productsViewed: WARM.products })).toBe('WARM');
    expect(at({ productsViewed: WARM.products - 1 })).toBe('BROWSING');
    expect(at({ sessions: WARM.sessions })).toBe('WARM');
    expect(at({ engagedSeconds: WARM.seconds })).toBe('WARM');
    expect(at({ engagedSeconds: WARM.seconds - 1 })).toBe('BROWSING');
    expect(at({ wishlistAdds: 1 })).toBe('WARM');
    expect(at({ returning: true })).toBe('WARM');
  });

  it('a single short look is browsing', () => {
    expect(interestLevel({ ...none, productsViewed: 1 })).toBe('BROWSING');
  });

  it('reads person ids and refuses anything else', () => {
    const uuid = '3f2c1d9e-8b7a-4c6d-9e5f-0a1b2c3d4e5f';
    expect(parsePerson(`u_${uuid}`)).toEqual({
      kind: 'account',
      userId: uuid,
    });
    expect(parsePerson(`o_${uuid}`)).toEqual({ kind: 'guest', orderId: uuid });
    expect(parsePerson(`v_${'a'.repeat(32)}`)).toEqual({
      kind: 'browser',
      visitorKey: 'a'.repeat(32),
    });
    // A phone number or anything else is not an id.
    expect(parsePerson('g_+8801711000000')).toBeNull();
    expect(parsePerson(`u_${uuid}'; --`)).toBeNull();
    expect(parsePerson(`v_${'A'.repeat(32)}`)).toBeNull();
  });
});
