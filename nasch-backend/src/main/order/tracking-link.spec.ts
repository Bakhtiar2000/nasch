import { tokenMatches, trackingToken, trackingUrl } from './tracking-link';

describe('tracking link', () => {
  const secret = 'a'.repeat(40);
  it('is stable, short and bound to number and phone', () => {
    const t = trackingToken(secret, 'NSC-1001', '01712345678');
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(trackingToken(secret, 'nsc-1001', '01712345678')).toBe(t);
    expect(trackingToken(secret, 'NSC-1002', '01712345678')).not.toBe(t);
    expect(trackingToken(secret, 'NSC-1001', '01812345678')).not.toBe(t);
    expect(trackingToken('b'.repeat(40), 'NSC-1001', '01712345678')).not.toBe(
      t,
    );
  });
  it('verifies only the exact token', () => {
    const t = trackingToken(secret, 'NSC-1001', '01712345678');
    expect(tokenMatches([secret], 'NSC-1001', '01712345678', t)).toBe(true);
    expect(tokenMatches([secret], 'NSC-1001', '01712345678', t.slice(1))).toBe(
      false,
    );
    expect(tokenMatches([secret], 'NSC-1001', '01712345678', `${t}x`)).toBe(
      false,
    );
    expect(tokenMatches([secret], 'NSC-1001', '01712345678', '')).toBe(false);
  });
  it('builds the storefront URL', () => {
    expect(trackingUrl('https://nasch.com.bd/', 'bn', 'NSC-1001', 'abc')).toBe(
      'https://nasch.com.bd/bn/order/NSC-1001?t=abc',
    );
  });
});
