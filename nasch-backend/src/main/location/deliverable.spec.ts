import { isDeliverable } from './deliverable';

const chain = (t = true, d = true, v = true, c = true) => ({
  isActive: t,
  district: {
    isActive: d,
    division: { isActive: v, country: { isActive: c } },
  },
});

describe('isDeliverable', () => {
  it('needs every level active', () => {
    expect(isDeliverable(chain())).toBe(true);
    expect(isDeliverable(chain(false))).toBe(false);
    expect(isDeliverable(chain(true, false))).toBe(false);
    expect(isDeliverable(chain(true, true, false))).toBe(false);
    expect(isDeliverable(chain(true, true, true, false))).toBe(false);
  });
});
