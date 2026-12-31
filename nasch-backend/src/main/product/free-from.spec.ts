import { freeFromCount, freeFromWhere } from './free-from';

describe('free-from filtering (D-102)', () => {
  it('needs the attribute declared and none of the values', () => {
    expect(freeFromWhere('allergens', ['nuts'])).toEqual([
      { attributes: { some: { attribute: { key: 'allergens' } } } },
      {
        attributes: {
          none: {
            attribute: { key: 'allergens' },
            option: { value: { in: ['nuts'] } },
          },
        },
      },
    ]);
  });

  it('counts what is left without an option', () => {
    expect(freeFromCount(10, 3)).toBe(7);
    expect(freeFromCount(2, 5)).toBe(0);
  });
});
