import {
  AttributeKind as K,
  AttributeRole as R,
  FulfilmentMode as F,
  Locale,
  ProductStatus as S,
} from 'src/generated/prisma';
import {
  cardImage,
  productProblems,
  withDefaultVariant,
  type DraftProduct,
  type TypeShape,
} from './product-rules';

const type: TypeShape = {
  attributes: [
    {
      attributeId: 'size',
      key: 'size',
      name: 'Size',
      kind: K.SELECT,
      role: R.VARIANT_AXIS,
      isMulti: false,
      isRequired: true,
      optionIds: new Set(['s80', 's200']),
    },
    {
      attributeId: 'cocoa',
      key: 'cocoa',
      name: 'Cocoa %',
      kind: K.NUMBER,
      role: R.DESCRIPTIVE,
      isMulti: false,
      isRequired: true,
      optionIds: new Set(),
    },
    {
      attributeId: 'allergens',
      key: 'allergens',
      name: 'Allergens',
      kind: K.SELECT,
      role: R.DESCRIPTIVE,
      isMulti: true,
      isRequired: false,
      optionIds: new Set(['milk', 'nuts', 'none']),
      noneOptionId: 'none',
    },
  ],
};

const good = (): DraftProduct => ({
  status: S.ACTIVE,
  fulfilmentMode: F.STOCKED,
  translations: [{ locale: Locale.en, name: 'Dark 70' }],
  variants: [
    {
      sku: 'D70-80',
      price: '450',
      stockQuantity: 10,
      isDefault: true,
      status: S.ACTIVE,
      options: [{ attributeId: 'size', optionId: 's80' }],
    },
    {
      sku: 'D70-200',
      price: '980.50',
      compareAtPrice: '1100',
      stockQuantity: 0,
      status: S.ACTIVE,
      options: [{ attributeId: 'size', optionId: 's200' }],
    },
  ],
  values: [
    { attributeId: 'cocoa', valueNumber: '70' },
    { attributeId: 'allergens', optionIds: ['milk', 'nuts'] },
  ],
  images: [],
});

const problems = (mutate: (p: DraftProduct) => void) => {
  const p = good();
  mutate(p);
  return productProblems(p, type);
};

describe('productProblems', () => {
  it('accepts a complete product', () =>
    expect(productProblems(good(), type)).toEqual([]));

  it('keeps "None of these" on its own (D-102)', () => {
    expect(
      problems(
        (p) =>
          (p.values[1] = { attributeId: 'allergens', optionIds: ['none'] }),
      ),
    ).toEqual([]);
    expect(
      problems(
        (p) =>
          (p.values[1] = {
            attributeId: 'allergens',
            optionIds: ['none', 'milk'],
          }),
      ),
    ).toEqual([expect.stringMatching(/None of these/)]);
  });

  it('needs a name, a variant, unique SKUs and one default', () => {
    expect(
      problems((p) => (p.translations = [{ locale: Locale.bn, name: '  ' }])),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/name/)]));
    expect(problems((p) => (p.variants = []))).toEqual(
      expect.arrayContaining([expect.stringMatching(/at least one variant/)]),
    );
    expect(problems((p) => (p.variants[1].sku = ' d70-80 '))).toEqual(
      expect.arrayContaining([expect.stringMatching(/unique/)]),
    );
    expect(problems((p) => (p.variants[1].isDefault = true))).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/one variant can be the default/),
      ]),
    );
  });

  it('validates money and stock', () => {
    expect(problems((p) => (p.variants[0].price = '0'))).toEqual(
      expect.arrayContaining([expect.stringMatching(/price/)]),
    );
    expect(problems((p) => (p.variants[0].compareAtPrice = '400'))).toEqual(
      expect.arrayContaining([expect.stringMatching(/compare-at/)]),
    );
    expect(problems((p) => (p.variants[0].stockQuantity = -1))).toEqual(
      expect.arrayContaining([expect.stringMatching(/stock/)]),
    );
    expect(problems((p) => (p.variants[0].stockQuantity = 1.5))).toEqual(
      expect.arrayContaining([expect.stringMatching(/stock/)]),
    );
  });

  it('made-to-order variants carry no stock', () => {
    expect(problems((p) => (p.fulfilmentMode = F.MADE_TO_ORDER))).toEqual(
      expect.arrayContaining([expect.stringMatching(/no stock number/)]),
    );
    expect(
      problems((p) => {
        p.fulfilmentMode = F.MADE_TO_ORDER;
        p.variants.forEach((v) => (v.stockQuantity = null));
      }),
    ).toEqual([]);
  });

  it('needs one option per axis, never a foreign or repeated combination', () => {
    expect(problems((p) => (p.variants[0].options = []))).toEqual(
      expect.arrayContaining([expect.stringMatching(/choose a Size/)]),
    );
    expect(
      problems(
        (p) =>
          (p.variants[0].options = [{ attributeId: 'size', optionId: 'nope' }]),
      ),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/invalid Size/)]));
    expect(
      problems(
        (p) =>
          (p.variants[1].options = [{ attributeId: 'size', optionId: 's80' }]),
      ),
    ).toEqual(
      expect.arrayContaining([expect.stringMatching(/same combination/)]),
    );
    expect(
      problems((p) =>
        p.variants[0].options.push({ attributeId: 'cocoa', optionId: 'x' }),
      ),
    ).toEqual(
      expect.arrayContaining([expect.stringMatching(/no such variant axis/)]),
    );
  });

  it('checks descriptive attributes by kind and requirement', () => {
    expect(problems((p) => (p.values = []))).toEqual(
      expect.arrayContaining([expect.stringMatching(/Cocoa % is required/)]),
    );
    expect(problems((p) => (p.values[0].valueNumber = 'abc'))).toEqual(
      expect.arrayContaining([expect.stringMatching(/enter a number/)]),
    );
    expect(problems((p) => (p.values[1].optionIds = ['gluten']))).toEqual(
      expect.arrayContaining([expect.stringMatching(/invalid value/)]),
    );
    expect(
      problems((p) =>
        p.values.push({ attributeId: 'size', optionIds: ['s80'] }),
      ),
    ).toEqual(
      expect.arrayContaining([expect.stringMatching(/does not belong/)]),
    );
  });

  it('refuses to publish without a live default variant, but allows a draft', () => {
    expect(
      problems((p) => p.variants.forEach((v) => (v.status = S.DRAFT))),
    ).toEqual(
      expect.arrayContaining([expect.stringMatching(/active variant/)]),
    );
    expect(
      problems((p) => {
        p.status = S.DRAFT;
        p.variants.forEach((v) => (v.status = S.DRAFT));
      }),
    ).toEqual([]);
    expect(problems((p) => (p.variants[0].status = S.DRAFT))).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/default variant must be active/),
      ]),
    );
  });

  it('caps images and checks a variant image points at a real SKU', () => {
    expect(
      problems((p) => (p.images = [{ url: '/a.jpg', variantSku: 'ghost' }])),
    ).toEqual(
      expect.arrayContaining([expect.stringMatching(/not in this product/)]),
    );
    expect(
      problems(
        (p) =>
          (p.images = Array.from({ length: 13 }, () => ({ url: '/a.jpg' }))),
      ),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/At most 12/)]));
  });
});

describe('withDefaultVariant', () => {
  it('keeps an explicit default', () => {
    const v = withDefaultVariant([
      { status: S.ACTIVE, isDefault: false },
      { status: S.ACTIVE, isDefault: true },
    ]);
    expect(v.map((x) => x.isDefault)).toEqual([false, true]);
  });
  it('picks the first active one otherwise', () => {
    const v = withDefaultVariant<{ status: S; isDefault?: boolean }>([
      { status: S.DRAFT },
      { status: S.ACTIVE },
      { status: S.ACTIVE },
    ]);
    expect(v.map((x) => !!x.isDefault)).toEqual([false, true, false]);
  });
});

describe('cardImage', () => {
  const imgs = [
    { variantId: 'v2', sortOrder: 0, url: 'v2.jpg' },
    { variantId: null, sortOrder: 1, url: 'shared.jpg' },
  ];
  it('prefers a product-level image, then the default variant’s', () => {
    expect(cardImage(imgs, 'v1')).toBe('shared.jpg');
    expect(cardImage([imgs[0]], 'v2')).toBe('v2.jpg');
    expect(cardImage([], null)).toBeNull();
  });
});
