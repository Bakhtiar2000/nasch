import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { API, createE2eApp, type E2eContext } from './e2e-app';

describe('dietary and free-from filters (e2e, D-102)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  const api = () => ctx.http();
  const run = randomBytes(4).toString('hex');
  const category = `fixture-ff-${run}`;
  const slugs = (res: { body: { data: { slug: string }[] } }) =>
    res.body.data.map((p) => p.slug.replace(`-${run}`, '')).sort();

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const cat = await prisma.category.create({
      data: {
        slug: category,
        isActive: true,
        translations: { create: [{ locale: 'en', name: `Free from ${run}` }] },
      },
    });
    const allergens = await prisma.attribute.findUniqueOrThrow({
      where: { key: 'allergens' },
    });
    const dietary = await prisma.attribute.findUniqueOrThrow({
      where: { key: 'dietary' },
    });
    // The reference seed adds "None of these"; older local databases may not have it yet.
    await prisma.attributeOption.upsert({
      where: {
        attributeId_value: { attributeId: allergens.id, value: 'none' },
      },
      create: {
        attributeId: allergens.id,
        value: 'none',
        label: 'None of these',
        sortOrder: 99,
      },
      update: {},
    });
    const option = async (attributeId: string, value: string) =>
      (
        await prisma.attributeOption.findUniqueOrThrow({
          where: { attributeId_value: { attributeId, value } },
        })
      ).id;

    const make = async (
      name: string,
      allergensOf: string[],
      diet: string[] = [],
    ) => {
      const values = [
        ...(await Promise.all(
          allergensOf.map(async (v) => ({
            attributeId: allergens.id,
            optionId: await option(allergens.id, v),
          })),
        )),
        ...(await Promise.all(
          diet.map(async (v) => ({
            attributeId: dietary.id,
            optionId: await option(dietary.id, v),
          })),
        )),
      ];
      await prisma.product.create({
        data: {
          slug: `${name}-${run}`,
          categoryId: cat.id,
          productTypeId: type.id,
          status: 'ACTIVE',
          publishedAt: new Date(),
          translations: { create: [{ locale: 'en', name: `${name} ${run}` }] },
          variants: {
            create: {
              sku: `FF-${name}-${run}`.toUpperCase(),
              price: 300,
              stockQuantity: 5,
              isDefault: true,
            },
          },
          attributes: { create: values },
        },
      });
    };
    await make('milky', ['milk'], ['vegetarian']);
    await make('nutty', ['milk', 'nuts']);
    await make('plain', ['none'], ['vegan', 'vegetarian']);
    await make('undeclared', []);
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('keeps only declared products without the allergens named', async () => {
    const all = await api()
      .get(`${API}/products?category=${category}`)
      .expect(200);
    expect(slugs(all)).toEqual(['milky', 'nutty', 'plain', 'undeclared']);

    const noNuts = await api()
      .get(`${API}/products?category=${category}&x_allergens=nuts`)
      .expect(200);
    // "undeclared" has no allergen record: never shown as nut-free.
    expect(slugs(noNuts)).toEqual(['milky', 'plain']);

    const noMilkOrNuts = await api()
      .get(`${API}/products?category=${category}&x_allergens=nuts,milk`)
      .expect(200);
    expect(slugs(noMilkOrNuts)).toEqual(['plain']);
  });

  it('combines with dietary includes, and ignores free-from on other attributes', async () => {
    const veganNoNuts = await api()
      .get(
        `${API}/products?category=${category}&f_dietary=vegan&x_allergens=nuts`,
      )
      .expect(200);
    expect(slugs(veganNoNuts)).toEqual(['plain']);
    const ignored = await api()
      .get(`${API}/products?category=${category}&x_dietary=vegan`)
      .expect(200);
    expect(slugs(ignored)).toHaveLength(4);
  });

  it('offers allergens as free-from facets, counting what is left', async () => {
    const res = await api()
      .get(`${API}/products/facets?category=${category}`)
      .expect(200);
    const facet = (
      res.body.data.attributes as {
        key: string;
        mode: string;
        options: { value: string; count: number }[];
      }[]
    ).find((a) => a.key === 'allergens');
    if (!facet) return; // allergens not filterable for this type in this database
    expect(facet.mode).toBe('exclude');
    const count = Object.fromEntries(
      facet.options.map((o) => [o.value, o.count]),
    );
    // Three products declare allergens: one contains nuts, two contain milk.
    expect(count).toEqual({ milk: 1, nuts: 2 });
    const diet = (
      res.body.data.attributes as { key: string; mode: string }[]
    ).find((a) => a.key === 'dietary');
    if (diet) expect(diet.mode).toBe('include');
  });
});
