import { canModerate, distribution, publicName } from './review-rules';

describe('publicName', () => {
  it('shows first name and last initial only', () => {
    expect(publicName('Nadia Karim')).toBe('Nadia K.');
    expect(publicName('  Md   Rafiqul  Islam ')).toBe('Md I.');
    expect(publicName('Ayesha')).toBe('Ayesha');
    expect(publicName('নাদিয়া করিম')).toBe('নাদিয়া ক.');
    expect(publicName('   ')).toBe('Customer');
  });
});

describe('moderation', () => {
  it('decides pending reviews and can reverse a decision', () => {
    expect(canModerate('PENDING', 'APPROVED')).toBe(true);
    expect(canModerate('PENDING', 'REJECTED')).toBe(true);
    expect(canModerate('APPROVED', 'REJECTED')).toBe(true);
    expect(canModerate('REJECTED', 'APPROVED')).toBe(true);
    expect(canModerate('APPROVED', 'APPROVED')).toBe(false);
    expect(canModerate('APPROVED', 'PENDING')).toBe(false);
  });
});

describe('distribution', () => {
  it('fills every star', () => {
    expect(
      distribution([
        { rating: 5, count: 3 },
        { rating: 2, count: 1 },
      ]),
    ).toEqual({
      1: 0,
      2: 1,
      3: 0,
      4: 0,
      5: 3,
    });
  });
});
