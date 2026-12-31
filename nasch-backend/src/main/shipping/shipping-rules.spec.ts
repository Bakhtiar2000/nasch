import { money } from 'src/utils/money';
import {
  deliveryFee,
  deliverySummary,
  pickRate,
  type RateFacts,
} from './shipping-rules';

const rate = (over: Partial<RateFacts>): RateFacts => ({
  scope: 'DEFAULT',
  divisionId: null,
  districtId: null,
  thanaId: null,
  fee: 120,
  extraPerKg: 0,
  freeOverSubtotal: null,
  isActive: true,
  ...over,
});
const place = { thanaId: 't1', districtId: 'd1', divisionId: 'v1' };

describe('pickRate', () => {
  const all = [
    rate({ scope: 'DEFAULT', fee: 120 }),
    rate({ scope: 'DIVISION', divisionId: 'v1', fee: 100 }),
    rate({ scope: 'DISTRICT', districtId: 'd1', fee: 80 }),
    rate({ scope: 'THANA', thanaId: 't1', fee: 60 }),
  ];
  it('prefers the most specific place', () => {
    expect(pickRate(all, place)?.fee).toBe(60);
    expect(pickRate(all, { ...place, thanaId: 'x' })?.fee).toBe(80);
    expect(
      pickRate(all, { thanaId: 'x', districtId: 'y', divisionId: 'v1' })?.fee,
    ).toBe(100);
    expect(
      pickRate(all, { thanaId: 'x', districtId: 'y', divisionId: 'z' })?.fee,
    ).toBe(120);
  });
  it('ignores switched-off rates', () => {
    const off = all.map((r) =>
      r.scope === 'THANA' ? { ...r, isActive: false } : r,
    );
    expect(pickRate(off, place)?.fee).toBe(80);
  });
  it('is null with nothing configured', () => {
    expect(pickRate([], place)).toBeNull();
  });
});

describe('deliveryFee', () => {
  it('charges the base fee', () => {
    expect(deliveryFee(rate({}), money(500), 300).toString()).toBe('120');
  });
  it('adds per full extra kilogram', () => {
    const r = rate({ extraPerKg: 30 });
    expect(deliveryFee(r, money(500), 1000).toString()).toBe('120');
    expect(deliveryFee(r, money(500), 1001).toString()).toBe('150');
    expect(deliveryFee(r, money(500), 3500).toString()).toBe('210');
  });
  it('is free at or above the threshold', () => {
    const r = rate({ freeOverSubtotal: 2000 });
    expect(deliveryFee(r, money(1999.99), 0).toString()).toBe('120');
    expect(deliveryFee(r, money(2000), 0).toString()).toBe('0');
  });
});

describe('deliverySummary', () => {
  it('is null with no live rate', () => {
    expect(deliverySummary([])).toBeNull();
    expect(deliverySummary([rate({ isActive: false })])).toBeNull();
  });

  it('reports the country-wide fee, its free threshold and the live range', () => {
    expect(
      deliverySummary([
        rate({ scope: 'DEFAULT', fee: '120.004', freeOverSubtotal: 3000 }),
        rate({ scope: 'DISTRICT', districtId: 'd1', fee: 60 }),
        rate({ scope: 'THANA', thanaId: 't1', fee: 200, isActive: false }),
      ]),
    ).toEqual({
      standardFee: '120.00',
      freeOverSubtotal: '3000.00',
      minFee: '60.00',
      maxFee: '120.00',
    });
  });

  it('has no standard fee when only local rates exist', () => {
    expect(
      deliverySummary([rate({ scope: 'DISTRICT', districtId: 'd1', fee: 80 })]),
    ).toEqual({
      standardFee: null,
      freeOverSubtotal: null,
      minFee: '80.00',
      maxFee: '80.00',
    });
  });
});
