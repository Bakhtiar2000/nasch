import { plausible, rate, vitalRoute } from './web-vitals';

describe('web vitals rules (D-86)', () => {
  it('rates on the published thresholds, boundaries inclusive', () => {
    expect(rate('LCP', 2500)).toBe('GOOD');
    expect(rate('LCP', 2501)).toBe('NEEDS_IMPROVEMENT');
    expect(rate('LCP', 4000)).toBe('NEEDS_IMPROVEMENT');
    expect(rate('LCP', 4001)).toBe('POOR');
    expect(rate('INP', 200)).toBe('GOOD');
    expect(rate('CLS', 0.1)).toBe('GOOD');
    expect(rate('CLS', 0.3)).toBe('POOR');
    expect(rate('TTFB', 900)).toBe('NEEDS_IMPROVEMENT');
  });

  it('drops impossible values', () => {
    expect(plausible('LCP', -1)).toBe(false);
    expect(plausible('LCP', Number.NaN)).toBe(false);
    expect(plausible('CLS', 11)).toBe(false);
    expect(plausible('INP', 120)).toBe(true);
  });

  it('keeps only known route patterns, never an address', () => {
    expect(vitalRoute('/product/[slug]')).toBe('/product/[slug]');
    expect(vitalRoute('/product/velvet-dark')).toBe('other');
    expect(vitalRoute('/order/NA-1001?phone=017')).toBe('other');
  });
});
