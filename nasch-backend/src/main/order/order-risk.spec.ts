import {
  addressLooksIncomplete,
  assessRisk,
  nameLooksMadeUp,
  riskHoldReason,
  riskLevel,
  type RiskSignals,
} from './order-risk';

const clean: RiskSignals = {
  history: { delivered: 0, failedDeliveries: 0, rejected: 0, openRecent: 0 },
  phonesOnDevice: 1,
  total: '1200.00',
  customerName: 'Nadia Karim',
  line1: 'House 12, Road 5, Gulshan 2',
  maxLineQuantity: 2,
  signedIn: true,
};

describe('order risk (D-91)', () => {
  it('scores an ordinary first order as low', () => {
    expect(assessRisk(clean, 5000)).toEqual({
      score: 0,
      level: 'LOW',
      reasons: [],
    });
  });

  it('adds up the reasons, largest first, capped at 100', () => {
    const a = assessRisk(
      {
        ...clean,
        history: {
          delivered: 0,
          failedDeliveries: 2,
          rejected: 1,
          openRecent: 3,
        },
        phonesOnDevice: 4,
        total: '6500',
        customerName: 'test',
        line1: 'abc',
        maxLineQuantity: 12,
        signedIn: false,
      },
      5000,
    );
    expect(a.score).toBe(100);
    expect(a.level).toBe('HIGH');
    expect(a.reasons[0]).toEqual({
      points: 70,
      text: '2 refused or failed deliveries to this phone before',
    });
    expect(a.reasons.map((r) => r.text)).toContain(
      'First order to this phone, ৳6,500 cash on delivery',
    );
  });

  it('lets delivered orders earn trust back', () => {
    const a = assessRisk(
      {
        ...clean,
        history: {
          delivered: 4,
          failedDeliveries: 1,
          rejected: 0,
          openRecent: 0,
        },
        total: '9000',
      },
      5000,
    );
    // 35 for the failure, −30 for four deliveries; no first-order points.
    expect(a.score).toBe(5);
    expect(a.reasons.at(-1)).toEqual({
      points: -30,
      text: '4 delivered orders to this phone',
    });
  });

  it('treats the high-value line as inclusive and money as decimal', () => {
    expect(assessRisk({ ...clean, total: '5000.00' }, 5000).score).toBe(20);
    expect(assessRisk({ ...clean, total: '4999.99' }, 5000).score).toBe(0);
  });

  it('spots made-up names and incomplete addresses', () => {
    expect(nameLooksMadeUp('Al')).toBe(true);
    expect(nameLooksMadeUp('12345')).toBe(true);
    expect(nameLooksMadeUp('Test User')).toBe(true);
    expect(nameLooksMadeUp('নাদিয়া')).toBe(false);
    expect(nameLooksMadeUp('Testimony Akter')).toBe(false);
    expect(addressLooksIncomplete('Dhaka')).toBe(true);
    expect(addressLooksIncomplete('asdf road 12345')).toBe(true);
    expect(addressLooksIncomplete('Flat 3B, House 7, Road 11, Banani')).toBe(
      false,
    );
  });

  it('names levels and writes a hold note with the top reasons', () => {
    expect([0, 19, 20, 49, 50].map(riskLevel)).toEqual([
      'LOW',
      'LOW',
      'MEDIUM',
      'MEDIUM',
      'HIGH',
    ]);
    const note = riskHoldReason(
      assessRisk(
        {
          ...clean,
          history: {
            delivered: 0,
            failedDeliveries: 1,
            rejected: 0,
            openRecent: 0,
          },
          customerName: 'xx',
        },
        5000,
      ),
    );
    expect(note).toBe(
      'Risk check: score 50. 1 refused or failed delivery to this phone before; The name looks made up. Call the customer before confirming.',
    );
  });
});
