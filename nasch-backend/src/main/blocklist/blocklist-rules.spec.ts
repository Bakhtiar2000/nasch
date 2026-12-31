import { blockLabel, contactKeys } from './blocklist-rules';

const c = {
  phone: '+8801712345678',
  thanaId: 't1',
  line1: 'House 12, Road 5',
  visitorKey: 'vk',
};

describe('blocklist keys (D-92)', () => {
  it('builds the keys checkout compares', () => {
    expect(contactKeys(c)).toEqual([
      { kind: 'PHONE', key: '+8801712345678' },
      { kind: 'ADDRESS', key: 't1|house 12 road 5' },
      { kind: 'DEVICE', key: 'vk' },
    ]);
    expect(contactKeys({ ...c, visitorKey: null })).toHaveLength(2);
  });

  it('matches an address however it is typed', () => {
    const [, a] = contactKeys({ ...c, line1: '  HOUSE 12 road-5 ' });
    expect(a.key).toBe('t1|house 12 road 5');
  });

  it('labels entries for staff without showing a browser key', () => {
    expect(blockLabel('PHONE', c)).toBe('01712345678');
    expect(blockLabel('ADDRESS', { ...c, thanaName: 'Gulshan' })).toBe(
      'House 12, Road 5, Gulshan',
    );
    expect(blockLabel('DEVICE', { ...c, orderNumber: 'NSC-9' })).toBe(
      'The browser that placed NSC-9',
    );
  });
});
