import { TtlCache } from './bought-together';

describe('bought-together cache (D-104)', () => {
  it('forgets entries after their time', () => {
    const c = new TtlCache<string[]>(1000, 10);
    c.set('a', ['x'], 0);
    expect(c.get('a', 500)).toEqual(['x']);
    expect(c.get('a', 1500)).toBeUndefined();
  });

  it('drops the oldest entry when full', () => {
    const c = new TtlCache<number>(10_000, 2);
    c.set('a', 1, 0);
    c.set('b', 2, 0);
    c.set('c', 3, 0);
    expect(c.get('a', 1)).toBeUndefined();
    expect(c.get('b', 1)).toBe(2);
    expect(c.get('c', 1)).toBe(3);
  });
});
