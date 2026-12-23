import { money } from 'src/utils/money';
import { bestCampaign, campaignPrice } from './campaign-price';

const rule = (o: object) => ({
  id: 'a',
  discountType: 'PERCENT' as const,
  discountValue: '10',
  startsAt: new Date('2026-01-01T00:00:00Z'),
  endsAt: new Date('2026-02-01T00:00:00Z'),
  ...o,
});

describe('campaignPrice', () => {
  it('rounds a percentage once, half up, to paisa', () => {
    expect(
      campaignPrice(money('333.33'), rule({ discountValue: '15' }))?.toString(),
    ).toBe('283.33'); // 333.33 − 49.9995
  });
  it('refuses a fixed amount that would make it free', () => {
    const fixed = rule({ discountType: 'FIXED', discountValue: '200' });
    expect(campaignPrice(money(200), fixed)).toBeNull();
    expect(campaignPrice(money(201), fixed)?.toString()).toBe('1');
  });
});

describe('bestCampaign', () => {
  const now = new Date('2026-01-15T00:00:00Z');
  it('breaks ties by id so load order never matters', () => {
    const a = rule({ id: 'b' });
    const b = rule({ id: 'a' });
    expect(bestCampaign(money(100), [a, b], now)?.rule.id).toBe('a');
    expect(bestCampaign(money(100), [b, a], now)?.rule.id).toBe('a');
  });
  it('treats the end as exclusive and the start as inclusive', () => {
    const r = rule({});
    expect(bestCampaign(money(100), [r], r.startsAt)).not.toBeNull();
    expect(bestCampaign(money(100), [r], r.endsAt)).toBeNull();
  });
});
