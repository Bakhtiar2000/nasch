import type { ReportService } from 'src/main/report/report.service';
import type { ConsoleRepository } from './console.repository';
import { ConsoleService } from './console.service';
import { EXPIRY_WINDOW_DAYS, partsFor } from './console-summary';

const repo = () =>
  ({
    ordersToConfirm: jest.fn().mockResolvedValue(3),
    ordersHeld: jest.fn().mockResolvedValue(1),
    cashToCollect: jest.fn().mockResolvedValue(2),
    returnsRequested: jest.fn().mockResolvedValue(4),
    lowStock: jest.fn().mockResolvedValue(5),
    expiringLots: jest.fn().mockResolvedValue(6),
    reviewsPending: jest.fn().mockResolvedValue(7),
    questionsPending: jest.fn().mockResolvedValue(8),
    leadsNew: jest.fn().mockResolvedValue(9),
  }) satisfies Record<keyof ConsoleRepository, jest.Mock>;

const reports = () => ({
  today: jest.fn().mockResolvedValue({
    day: '2027-01-01',
    ordersPlaced: 12,
    moneyReceived: '4500.00',
  }),
});

describe('partsFor', () => {
  it('gives each part only to whoever may open its page', () => {
    expect(partsFor(['orders.view'])).toEqual(['orders']);
    expect(partsFor(['reviews.moderate', 'reports.view'])).toEqual([
      'moderation',
      'today',
    ]);
    expect(partsFor([])).toEqual([]);
    expect(partsFor(undefined)).toEqual([]);
  });
});

describe('ConsoleService.summary', () => {
  it('counts nothing the caller may not see, and asks the database nothing for it', async () => {
    const r = repo();
    const rep = reports();
    const s = new ConsoleService(
      r as unknown as ConsoleRepository,
      rep as unknown as ReportService,
    );
    const out = await s.summary(['orders.view']);
    expect(out).toEqual({
      orders: { toConfirm: 3, held: 1, cashToCollect: 2 },
    });
    expect(r.reviewsPending).not.toHaveBeenCalled();
    expect(r.lowStock).not.toHaveBeenCalled();
    expect(rep.today).not.toHaveBeenCalled();
  });

  it('counts lots expiring within the window from today in Dhaka', async () => {
    const r = repo();
    const s = new ConsoleService(
      r as unknown as ConsoleRepository,
      reports() as unknown as ReportService,
    );
    // 20:00 UTC on 31 Dec is already 1 Jan in Dhaka.
    const out = await s.summary(
      ['inventory.view'],
      new Date('2026-12-31T20:00:00Z'),
    );
    expect(out.stock).toEqual({
      low: 5,
      expiringLots: 6,
      expiryWindowDays: EXPIRY_WINDOW_DAYS,
    });
    expect(r.expiringLots).toHaveBeenCalledWith(
      new Date('2027-01-15T00:00:00Z'),
    );
  });

  it('gives the owner every part', async () => {
    const s = new ConsoleService(
      repo() as unknown as ConsoleRepository,
      reports() as unknown as ReportService,
    );
    const out = await s.summary([
      'orders.view',
      'returns.manage',
      'inventory.view',
      'reviews.moderate',
      'crm.manage',
      'reports.view',
    ]);
    expect(Object.keys(out).sort()).toEqual(
      ['leads', 'moderation', 'orders', 'returns', 'stock', 'today'].sort(),
    );
    expect(out.today?.moneyReceived).toBe('4500.00');
  });
});
