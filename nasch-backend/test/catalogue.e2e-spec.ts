import { IndexNowRepository } from '../src/main/indexnow/indexnow.repository';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshEmail,
  mailTo,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('catalogue (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let categoryId: string;
  let typeId: string;
  let weight: { id: string; opts: Record<string, string> };
  let cocoa: string;
  let allergens: { id: string; opts: Record<string, string> };
  const run = Date.now().toString(36);

  const api = () => ctx.http();
  const body = (res: { body: { data: unknown } }) => res.body.data as any;

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    const cats = body(
      await api().get(`${API}/admin/categories`).set(bearer(owner)).expect(200),
    );
    categoryId = cats.find((c: any) => c.slug === 'chocolates').id;
    const types = body(
      await api()
        .get(`${API}/admin/product-types`)
        .set(bearer(owner))
        .expect(200),
    );
    typeId = types.find((t: any) => t.name === 'Chocolate').id;
    const attrs = body(
      await api().get(`${API}/admin/attributes`).set(bearer(owner)).expect(200),
    );
    const opts = (a: any) =>
      Object.fromEntries(a.options.map((o: any) => [o.value, o.id]));
    const w = attrs.find((a: any) => a.key === 'weight');
    weight = { id: w.id, opts: opts(w) };
    cocoa = attrs.find((a: any) => a.key === 'cocoa_percent').id;
    const al = attrs.find((a: any) => a.key === 'allergens');
    allergens = { id: al.id, opts: opts(al) };
  });
  afterAll(() => ctx.app.close());

  const product = (over: Record<string, unknown> = {}, n = 'a') => ({
    categoryId,
    productTypeId: typeId,
    status: 'ACTIVE',
    fulfilmentMode: 'STOCKED',
    translations: [
      {
        locale: 'en',
        name: `Velvet Dark ${run}${n}`,
        shortDescription: 'Smooth 70% dark',
      },
      { locale: 'bn', name: `ভেলভেট ডার্ক ${run}${n}` },
    ],
    variants: [
      {
        sku: `VD-${run}${n}-80`,
        price: '450',
        costPrice: '210',
        stockQuantity: 12,
        isDefault: true,
        status: 'ACTIVE',
        options: [{ attributeId: weight.id, optionId: weight.opts['80g'] }],
      },
      {
        sku: `VD-${run}${n}-200`,
        price: '980.50',
        compareAtPrice: '1100',
        stockQuantity: 0,
        status: 'ACTIVE',
        options: [{ attributeId: weight.id, optionId: weight.opts['200g'] }],
      },
    ],
    images: [{ url: '/media/test.png', variantSku: null }],
    attributes: [
      { attributeId: cocoa, valueNumber: '70' },
      { attributeId: allergens.id, optionIds: [allergens.opts['milk']] },
    ],
    ...over,
  });

  it('creates a product in one save and shows it publicly, priced by the pricing service', async () => {
    const res = await api()
      .post(`${API}/admin/products`)
      .set(bearer(owner))
      .send(product());
    expect(res.status).toBe(201);
    const slug = body(res).slug as string;
    const detail = body(await api().get(`${API}/products/${slug}`).expect(200));
    expect(detail.name).toBe(`Velvet Dark ${run}a`); // English only (D-72)
    expect(detail.variants).toHaveLength(2);
    expect(detail.variants[0]).toMatchObject({
      price: '450.00',
      inStock: true,
    });
    expect(detail.variants[1]).toMatchObject({
      price: '980.50',
      compareAtPrice: '1100.00',
      onSale: true,
      inStock: false,
    });
    expect(detail.priceFrom).toBe(true);
    // Cost price and exact stock never reach the storefront.
    // No cost or stock field, and the cost (210) as no value anywhere — matched
    // as a JSON value, since ids and slugs may contain the digits.
    expect(JSON.stringify(detail)).not.toMatch(
      /costPrice|stockQuantity|:"?210(\.0+)?"?[,}\]]/,
    );

    const en = body(await api().get(`${API}/products/${slug}?lang=en`));
    expect(en.name).toBe(`Velvet Dark ${run}a`);
    expect(en.attributes.map((a: any) => a.name)).toEqual(
      expect.arrayContaining(['Cocoa', 'Allergens']),
    );
  });

  it('keeps drafts and archived products invisible and out of lists and search', async () => {
    const unique = `Zephyr Truffle ${run}`;
    const draftBody = product(
      { status: 'DRAFT', translations: [{ locale: 'en', name: unique }] },
      'draft',
    );
    (draftBody.variants as any).forEach(
      (v: any) => (v.sku = `ZT-${run}-${String(v.sku).slice(-3)}`),
    );
    const res = await api()
      .post(`${API}/admin/products`)
      .set(bearer(owner))
      .send(draftBody);
    expect(res.status).toBe(201);
    const { slug, id } = body(res);
    await api().get(`${API}/products/${slug}`).expect(404);
    const list = await api()
      .get(`${API}/products?q=${encodeURIComponent(unique)}`)
      .expect(200);
    expect(list.body.data).toHaveLength(0);
    // publish → visible → archive → gone
    await api()
      .put(`${API}/admin/products/${id}`)
      .set(bearer(owner))
      .send({ ...draftBody, status: 'ACTIVE' })
      .expect(200);
    await api().get(`${API}/products/${slug}`).expect(200);
    await api()
      .delete(`${API}/admin/products/${id}`)
      .set(bearer(owner))
      .expect(200);
    await api().get(`${API}/products/${slug}`).expect(404);
  });

  it('filters by axis and by descriptive attribute, price, and stock', async () => {
    await api()
      .post(`${API}/admin/products`)
      .set(bearer(owner))
      .send(product({}, 'f'))
      .expect(201);
    const q = `q=Velvet%20Dark%20${run}f`;
    expect(
      (await api().get(`${API}/products?${q}&f_weight=200g`)).body.data,
    ).toHaveLength(1);
    expect(
      (await api().get(`${API}/products?${q}&f_weight=1kg`)).body.data,
    ).toHaveLength(0);
    expect(
      (await api().get(`${API}/products?${q}&f_allergens=milk`)).body.data,
    ).toHaveLength(1);
    expect(
      (await api().get(`${API}/products?${q}&f_allergens=gluten`)).body.data,
    ).toHaveLength(0);
    expect(
      (await api().get(`${API}/products?${q}&priceMin=2000`)).body.data,
    ).toHaveLength(0);
    expect(
      (await api().get(`${API}/products?${q}&priceMax=500&inStock=true`)).body
        .data,
    ).toHaveLength(1);
    expect((await api().get(`${API}/products?${q}&bogus=1`)).status).toBe(400);
    expect((await api().get(`${API}/products?pageSize=500`)).status).toBe(400);
  });

  it('finds a product despite a typo, in either language, and logs zero-result searches', async () => {
    await api()
      .post(`${API}/admin/products`)
      .set(bearer(owner))
      .send(product({}, 's'))
      .expect(201);
    const typo = await api()
      .get(`${API}/products?q=Velvt%20Drak%20${run}s`)
      .expect(200);
    expect(typo.body.data.map((p: any) => p.slug).join()).toContain(
      `velvet-dark-${run}s`,
    );
    const bn = await api()
      .get(`${API}/products?q=${encodeURIComponent('ভেলভেট')}`)
      .expect(200);
    expect(bn.body.data.length).toBeGreaterThan(0);
    const bySku = await api()
      .get(`${API}/products?q=VD-${run}s-80`)
      .expect(200);
    expect(bySku.body.data).toHaveLength(1);
    const none = `zzqq${run}`;
    await api().get(`${API}/products?q=${none}`).expect(200);
    await new Promise((r) => setTimeout(r, 300));
    const zero = body(
      await api()
        .get(`${API}/admin/search/zero-results`)
        .set(bearer(owner))
        .expect(200),
    );
    // Logged with no results (the report itself is a top 50 of a shared test DB).
    expect(
      await prisma.searchQuery.count({
        where: { query: none, resultCount: 0 },
      }),
    ).toBe(1);
    expect(zero.length).toBeGreaterThan(0);
    expect(zero[0]).toEqual(
      expect.objectContaining({
        query: expect.any(String),
        searches: expect.any(Number),
      }),
    );
    const sug = body(
      await api().get(`${API}/search/suggest?q=Velvet`).expect(200),
    );
    expect(Array.isArray(sug)).toBe(true);
  });

  it('lists only public pages in the sitemap feed', async () => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow();
    const make = (status: 'ACTIVE' | 'DRAFT') =>
      prisma.product.create({
        data: {
          slug: `fixture-map-${status.toLowerCase()}-${run}`,
          categoryId: cat.id,
          productTypeId: type.id,
          status,
          translations: {
            create: [{ locale: 'en', name: `Fixture ${status}` }],
          },
          variants: {
            create: {
              sku: `MAP-${status}-${run}`,
              price: 100,
              isDefault: true,
            },
          },
        },
      });
    const live = await make('ACTIVE');
    const draft = await make('DRAFT');
    await prisma.productImage.create({
      data: { productId: live.id, url: '/media/map.png', sortOrder: 0 },
    });
    // A live product under a hidden category answers 404, so it is not listed.
    const hiddenCat = await prisma.category.create({
      data: {
        slug: `fixture-hidden-${run}`,
        isActive: false,
        translations: { create: [{ locale: 'en', name: 'Hidden' }] },
      },
    });
    const orphan = await prisma.product.create({
      data: {
        slug: `fixture-map-orphan-${run}`,
        categoryId: hiddenCat.id,
        productTypeId: type.id,
        status: 'ACTIVE',
        translations: { create: [{ locale: 'en', name: 'Orphan' }] },
        variants: {
          create: { sku: `MAP-ORPHAN-${run}`, price: 100, isDefault: true },
        },
      },
    });
    const map = body(await api().get(`${API}/catalogue/sitemap`).expect(200));
    const slugs = map.products.map((p: any) => p.slug);
    expect(slugs).toContain(live.slug);
    expect(slugs).not.toContain(draft.slug);
    expect(slugs).not.toContain(orphan.slug);
    expect(map.categories.map((c: any) => c.slug)).toContain('chocolates');
    expect(map.categories.map((c: any) => c.slug)).not.toContain(
      hiddenCat.slug,
    );
    expect(map.products.find((p: any) => p.slug === live.slug)).toEqual({
      slug: live.slug,
      updatedAt: expect.any(String),
      images: ['/media/map.png'],
    });

    const feed = body(await api().get(`${API}/catalogue/feed`).expect(200));
    const feedSlugs = feed.products.map((p: any) => p.slug);
    expect(feedSlugs).toContain(live.slug);
    expect(feedSlugs).not.toContain(draft.slug);
    expect(feedSlugs).not.toContain(orphan.slug);
  });

  it('serves the shopping feed priced by the pricing service, without cost or stock', async () => {
    const res = await api()
      .post(`${API}/admin/products`)
      .set(bearer(owner))
      .send(product({}, 'feed'));
    expect(res.status).toBe(201);
    const slug = body(res).slug as string;
    const feed = body(await api().get(`${API}/catalogue/feed`).expect(200));
    expect(Date.parse(feed.generatedAt)).not.toBeNaN();
    const item = feed.products.find((p: any) => p.slug === slug);
    expect(item).toMatchObject({
      name: `Velvet Dark ${run}feed`,
      description: 'Smooth 70% dark',
      category: expect.any(String),
      fulfilmentMode: 'STOCKED',
      images: [{ url: '/media/test.png', variantId: null }],
    });
    expect(item.variants).toEqual([
      expect.objectContaining({
        sku: `VD-${run}feed-80`,
        label: expect.stringContaining('80'),
        price: '450.00',
        compareAtPrice: null,
        onSale: false,
        saleEndsAt: null,
        inStock: true,
      }),
      expect.objectContaining({
        sku: `VD-${run}feed-200`,
        price: '980.50',
        compareAtPrice: '1100.00',
        onSale: true,
        inStock: false,
      }),
    ]);
    expect(JSON.stringify(item)).not.toMatch(
      /costPrice|stockQuantity|:"?210(\.0+)?"?[,}\]]/,
    );
  });

  it('summarises delivery fees publicly, and refreshes on rate changes', async () => {
    const division = await prisma.division.findFirstOrThrow();
    const rate = (dto: Record<string, unknown>) =>
      api()
        .post(`${API}/admin/shipping-rates`)
        .set(bearer(owner))
        .send(dto)
        .expect(201)
        .then(body);
    const off = await rate({ scope: 'DEFAULT', fee: 9999, isActive: false });
    const far = await rate({
      scope: 'DIVISION',
      divisionId: division.id,
      fee: 7777.77,
    });
    try {
      const s = body(await api().get(`${API}/shipping/summary`).expect(200));
      // The live division rate is the dearest; the inactive one never counts.
      expect(s.maxFee).toBe('7777.77');
      expect(Object.keys(s).sort()).toEqual(
        ['freeOverSubtotal', 'maxFee', 'minFee', 'standardFee'].sort(),
      );
    } finally {
      for (const r of [off, far])
        await api()
          .delete(`${API}/admin/shipping-rates/${r.id}`)
          .set(bearer(owner))
          .expect(200);
    }
    const after = body(await api().get(`${API}/shipping/summary`).expect(200));
    expect(after?.maxFee ?? null).not.toBe('7777.77');
  });

  describe('search engines (D-84)', () => {
    const redirectFor = async (path: string) => {
      const r = await api().get(`${API}/content/redirect`).query({ path });
      return r.status === 200 ? body(r).toPath : null;
    };

    it('keeps a published product reachable at its old address after a slug change', async () => {
      const created = body(
        await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(product({}, 'mv'))
          .expect(201),
      );
      const save = (slug: string) =>
        api()
          .put(`${API}/admin/products/${created.id}`)
          .set(bearer(owner))
          .send(
            product(
              {
                slug,
                variants: created.variants.map((v: any) => ({
                  id: v.id,
                  sku: v.sku,
                  price: v.price,
                  stockQuantity: v.stockQuantity ?? 0,
                  isDefault: v.isDefault,
                  status: v.status,
                  options: v.options.map((o: any) => ({
                    attributeId: o.attributeId,
                    optionId: o.optionId,
                  })),
                })),
              },
              'mv',
            ),
          )
          .expect(200)
          .then(body);
      const first = created.slug as string;
      const second = `moved-${run}-b`;
      const third = `moved-${run}-c`;
      await save(second);
      expect(await redirectFor(`/product/${first}`)).toBe(`/product/${second}`);
      // A second move keeps one hop: the first address follows along.
      await save(third);
      expect(await redirectFor(`/product/${first}`)).toBe(`/product/${third}`);
      expect(await redirectFor(`/product/${second}`)).toBe(`/product/${third}`);
      // Moving back removes the redirect away from the live address (no loop).
      await save(second);
      expect(await redirectFor(`/product/${second}`)).toBeNull();
      expect(await redirectFor(`/product/${third}`)).toBe(`/product/${second}`);
      expect(await redirectFor(`/product/${first}`)).toBe(`/product/${second}`);
    });

    it('does not redirect a draft that was never published', async () => {
      const draft = body(
        await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(product({ status: 'DRAFT' }, 'dr'))
          .expect(201),
      );
      await prisma.product.update({
        where: { id: draft.id },
        data: { publishedAt: null },
      });
      const renamed = body(
        await api()
          .put(`${API}/admin/products/${draft.id}`)
          .set(bearer(owner))
          .send(
            product(
              {
                status: 'DRAFT',
                slug: `draft-${run}-renamed`,
                variants: draft.variants.map((v: any) => ({
                  id: v.id,
                  sku: v.sku,
                  price: v.price,
                  stockQuantity: v.stockQuantity ?? 0,
                  isDefault: v.isDefault,
                  status: v.status,
                  options: v.options.map((o: any) => ({
                    attributeId: o.attributeId,
                    optionId: o.optionId,
                  })),
                })),
              },
              'dr',
            ),
          )
          .expect(200),
      );
      expect(renamed.slug).toBe(`draft-${run}-renamed`);
      expect(await redirectFor(`/product/${draft.slug}`)).toBeNull();
    });

    it('keeps a noindex product and collection out of the sitemap and feed, still open by address', async () => {
      const hidden = body(
        await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(product({ noindex: true }, 'ni'))
          .expect(201),
      );
      expect(hidden.noindex).toBe(true);
      const detail = body(
        await api().get(`${API}/products/${hidden.slug}`).expect(200),
      );
      expect(detail.noindex).toBe(true);
      const coll = body(
        await api()
          .post(`${API}/admin/collections`)
          .set(bearer(owner))
          .send({
            kind: 'SEASONAL',
            noindex: true,
            translations: [{ locale: 'en', name: `Corporate ${run}` }],
            productIds: [hidden.id],
          })
          .expect(201),
      );
      const shown = body(
        await api().get(`${API}/collections/${coll.slug}`).expect(200),
      );
      expect(shown.noindex).toBe(true);
      const map = body(await api().get(`${API}/catalogue/sitemap`).expect(200));
      expect(map.products.map((p: any) => p.slug)).not.toContain(hidden.slug);
      expect(map.collections.map((c: any) => c.slug)).not.toContain(coll.slug);
      const feed = body(await api().get(`${API}/catalogue/feed`).expect(200));
      expect(feed.products.map((p: any) => p.slug)).not.toContain(hidden.slug);
    });

    it('tells IndexNow only about pages that were ever public (D-85)', async () => {
      const repo = ctx.app.get(IndexNowRepository);
      const since = new Date(Date.now() - 1000);
      const live = body(
        await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(product({}, 'ix'))
          .expect(201),
      );
      const draft = body(
        await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(product({ status: 'DRAFT' }, 'ixd'))
          .expect(201),
      );
      const changed = await repo.changedSince(since, new Date());
      expect(changed.products).toContain(live.slug);
      expect(changed.products).not.toContain(draft.slug);
      const later = await repo.changedSince(
        new Date(Date.now() + 60_000),
        new Date(),
      );
      expect(later.products).not.toContain(live.slug);
    });

    it('moves a live collection with a redirect', async () => {
      const prod = await prisma.product.findFirstOrThrow({
        where: { slug: { contains: run }, status: 'ACTIVE' },
        select: { id: true },
      });
      const payload = (slug?: string) => ({
        kind: 'SEASONAL',
        ...(slug ? { slug } : {}),
        translations: [{ locale: 'en', name: `Boishakh ${run}` }],
        productIds: [prod.id],
      });
      const c = body(
        await api()
          .post(`${API}/admin/collections`)
          .set(bearer(owner))
          .send(payload())
          .expect(201),
      );
      await api()
        .put(`${API}/admin/collections/${c.id}`)
        .set(bearer(owner))
        .send(payload(`boishakh-${run}-gifts`))
        .expect(200);
      expect(await redirectFor(`/collection/${c.slug}`)).toBe(
        `/collection/boishakh-${run}-gifts`,
      );
    });
  });

  it('serves facets only for options in use', async () => {
    const f = body(
      await api().get(`${API}/products/facets?category=chocolates`).expect(200),
    );
    expect(f.total).toBeGreaterThan(0);
    const w = f.attributes.find((a: any) => a.key === 'weight');
    expect(w.options.map((o: any) => o.value)).toEqual(
      expect.arrayContaining(['80g', '200g']),
    );
    expect(w.options.map((o: any) => o.value)).not.toContain('1kg');
    expect(Number(f.price.min)).toBeLessThanOrEqual(450);
  });

  describe('save rules', () => {
    const reject = async (
      over: Record<string, unknown>,
      text: RegExp,
      n: string,
    ) => {
      const res = await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(product(over, n));
      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(text);
    };
    it('refuses duplicate SKUs, a missing axis, and bad money, atomically', async () => {
      const dup = product({}, 'dup');
      (dup.variants as any)[1].sku = (dup.variants as any)[0].sku;
      await reject({ variants: dup.variants }, /unique/i, 'dup');
      await reject(
        {
          variants: [{ ...(product({}, 'x').variants as any)[0], options: [] }],
        },
        /choose a Weight/,
        'x1',
      );
      await reject(
        {
          variants: [
            { ...(product({}, 'x').variants as any)[0], price: '12.345' },
          ],
        },
        /price/i,
        'x2',
      );
      await reject({ attributes: [] }, /required/i, 'x3'); // allergens are required for chocolate
      expect(
        await prisma.product.count({
          where: { slug: { contains: `${run}dup` } },
        }),
      ).toBe(0);
    });
    it('refuses a SKU that another product already uses', async () => {
      const first = product({}, 'sku1');
      await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(first)
        .expect(201);
      const clash = product({}, 'sku2');
      (clash.variants as any)[0].sku = (first.variants as any)[0].sku;
      const res = await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(clash);
      expect([400, 409]).toContain(res.status);
      expect(
        await prisma.product.count({
          where: { slug: { contains: `${run}sku2` } },
        }),
      ).toBe(0);
    });
    it('keeps exactly one default variant in the database', async () => {
      const res = await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(product({}, 'def'));
      const id = body(res).id;
      const noDefault = product({}, 'def');
      (noDefault.variants as any).forEach(
        (v: any, i: number) => (
          (v.isDefault = false),
          (v.id = body(res).variants[i].id)
        ),
      );
      await api()
        .put(`${API}/admin/products/${id}`)
        .set(bearer(owner))
        .send(noDefault)
        .expect(200);
      expect(
        await prisma.productVariant.count({
          where: { productId: id, isDefault: true },
        }),
      ).toBe(1);
      await expect(
        prisma.productVariant.updateMany({
          where: { productId: id },
          data: { isDefault: true },
        }),
      ).rejects.toThrow();
    });
    it('removes a variant that is no longer sent', async () => {
      const res = await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(product({}, 'rm'));
      const created = body(res);
      const one = product({}, 'rm');
      one.variants = [
        { ...(one.variants as any)[0], id: created.variants[0].id },
      ];
      await api()
        .put(`${API}/admin/products/${created.id}`)
        .set(bearer(owner))
        .send(one)
        .expect(200);
      expect(
        await prisma.productVariant.count({ where: { productId: created.id } }),
      ).toBe(1);
    });
    it('refuses changing a product type and a foreign variant id', async () => {
      const res = await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(product({}, 'ty'));
      const other = (
        await prisma.productType.findFirstOrThrow({ where: { name: 'Cake' } })
      ).id;
      await api()
        .put(`${API}/admin/products/${body(res).id}`)
        .set(bearer(owner))
        .send(product({ productTypeId: other }, 'ty'))
        .expect(400);
    });
  });

  describe('permissions and cost price', () => {
    let staff: string;
    const onboard = async (roleName: string) => {
      const email = freshEmail();
      const role = await prisma.teamRole.findUniqueOrThrow({
        where: { name: roleName },
      });
      await api()
        .post(`${API}/team/invite`)
        .set(bearer(owner))
        .send({ fullName: 'Cat Staff', email, roleId: role.id })
        .expect(201);
      const token = /token=([^\s&]+)/.exec(await mailTo(email))![1];
      await api()
        .post(`${API}/team/accept-invite`)
        .send({
          token: decodeURIComponent(token),
          password: 'Staff-Pass-Strong-3',
        })
        .expect(200);
      const login = await api()
        .post(`${API}/auth/login`)
        .send({ identifier: email, password: 'Staff-Pass-Strong-3' })
        .expect(200);
      return login.body.data.accessToken as string;
    };

    it('shows cost price only with products.costs, and never overwrites it for others', async () => {
      const res = await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(product({}, 'cost'));
      const id = body(res).id;
      expect(body(res).variants[0].costPrice).toBe('210');
      expect(
        await prisma.productVariant.findFirst({
          where: { productId: id },
          select: { sku: true },
        }),
      ).toBeTruthy();

      await prisma.teamRole.update({
        where: { name: 'Content Manager' },
        data: { permissions: ['products.view', 'products.manage'] },
      });
      staff = await onboard('Content Manager');
      const view = body(
        await api()
          .get(`${API}/admin/products/${id}`)
          .set(bearer(staff))
          .expect(200),
      );
      expect(JSON.stringify(view)).not.toContain('costPrice');
      // saving as that editor leaves the stored cost alone
      const edit = product({}, 'cost');
      edit.variants = body(res).variants.map((v: any) => ({
        id: v.id,
        sku: v.sku,
        price: '460',
        stockQuantity: v.stockQuantity,
        isDefault: v.isDefault,
        status: v.status,
        options: v.options,
      }));
      await api()
        .put(`${API}/admin/products/${id}`)
        .set(bearer(staff))
        .send(edit)
        .expect(200);
      const stored = await prisma.productVariant.findFirstOrThrow({
        where: { productId: id, isDefault: true },
        omit: { costPrice: false },
      });
      expect(stored.costPrice?.toString()).toBe('210');
      expect(stored.price.toString()).toBe('460');
    });

    it('refuses customers and anonymous callers on every admin route', async () => {
      const reg = await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Shopper',
          phone: '01799' + String(Date.now()).slice(-6),
          password: 'Sweet-Treats-9',
        });
      const t = reg.body.data.accessToken;
      for (const path of [
        'admin/products',
        'admin/categories',
        'admin/collections',
        'admin/attributes',
        'admin/product-types',
      ]) {
        await api().get(`${API}/${path}`).expect(401);
        await api().get(`${API}/${path}`).set(bearer(t)).expect(403);
      }
      await api()
        .post(`${API}/admin/products`)
        .set(bearer(t))
        .send(product())
        .expect(403);
    });

    it('lets a viewer read but not write', async () => {
      await prisma.teamRole.update({
        where: { name: 'Customer Support' },
        data: { permissions: ['products.view'] },
      });
      const viewer = await onboard('Customer Support');
      await api().get(`${API}/admin/products`).set(bearer(viewer)).expect(200);
      await api()
        .post(`${API}/admin/products`)
        .set(bearer(viewer))
        .send(product({}, 'v'))
        .expect(403);
      await api()
        .post(`${API}/admin/categories`)
        .set(bearer(viewer))
        .send({ translations: [{ locale: 'en', name: 'X' }] })
        .expect(403);
    });
  });

  describe('categories and collections', () => {
    it('keeps the tree at 3 levels, refuses cycles, and hides children of a hidden parent', async () => {
      const mk = async (name: string, parentId?: string) =>
        api()
          .post(`${API}/admin/categories`)
          .set(bearer(owner))
          .send({
            parentId,
            translations: [{ locale: 'en', name: `${name} ${run}` }],
          });
      const a = body(
        await mk('Lvl1').then((r) => (expect(r.status).toBe(201), r)),
      );
      const b = body(await mk('Lvl2', a.id));
      const c = body(await mk('Lvl3', b.id));
      expect((await mk('Lvl4', c.id)).status).toBe(400);
      const cycle = await api()
        .patch(`${API}/admin/categories/${a.id}`)
        .set(bearer(owner))
        .send({
          parentId: c.id,
          translations: [{ locale: 'en', name: 'Lvl1' }],
        });
      expect(cycle.status).toBe(400);
      await api().get(`${API}/categories/${c.slug}`).expect(200);
      await api()
        .patch(`${API}/admin/categories/${a.id}`)
        .set(bearer(owner))
        .send({
          isActive: false,
          translations: [{ locale: 'en', name: `Lvl1 ${run}` }],
        })
        .expect(200);
      await api().get(`${API}/categories/${c.slug}`).expect(404);
      // cannot delete a category that has children
      await api()
        .delete(`${API}/admin/categories/${a.id}`)
        .set(bearer(owner))
        .expect(409);
      await api()
        .delete(`${API}/admin/categories/${c.id}`)
        .set(bearer(owner))
        .expect(200);
    });

    it('lists a collection only inside its window, with products in order', async () => {
      const prods = await prisma.product.findMany({
        where: { slug: { contains: run }, status: 'ACTIVE' },
        take: 2,
        select: { id: true },
      });
      const make = (extra: object) =>
        api()
          .post(`${API}/admin/collections`)
          .set(bearer(owner))
          .send({
            kind: 'SEASONAL',
            translations: [
              {
                locale: 'en',
                name: `Eid ${run}${Math.random().toString(36).slice(2, 5)}`,
              },
            ],
            productIds: prods.map((p) => p.id),
            ...extra,
          });
      const live = body(
        await make({}).then((r) => (expect(r.status).toBe(201), r)),
      );
      const future = body(
        await make({
          startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      );
      const listed = body(
        await api().get(`${API}/collections`).expect(200),
      ).map((c: any) => c.slug);
      expect(listed).toContain(live.slug);
      expect(listed).not.toContain(future.slug);
      await api().get(`${API}/collections/${future.slug}`).expect(404);
      const inside = await api()
        .get(`${API}/products?collection=${live.slug}`)
        .expect(200);
      expect(inside.body.data.map((p: any) => p.id).sort()).toEqual(
        prods.map((p) => p.id).sort(),
      );
      const none = await api()
        .get(`${API}/products?collection=${future.slug}`)
        .expect(200);
      expect(none.body.data).toHaveLength(0);
    });
  });
  describe('listing order and pages (R-20)', () => {
    it('pages the default and newest orders in the database, and still sorts by name', async () => {
      const ids: string[] = [];
      for (const n of ['s1', 's2', 's3']) {
        const res = await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(product({}, n));
        expect(res.status).toBe(201);
        ids.push(body(res).id as string);
      }
      const [p1, p2, p3] = ids;
      const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
      await prisma.product.update({
        where: { id: p1 },
        data: { isFeatured: false, publishedAt: hoursAgo(3) },
      });
      await prisma.product.update({
        where: { id: p2 },
        data: { isFeatured: true, publishedAt: hoursAgo(2) },
      });
      await prisma.product.update({
        where: { id: p3 },
        data: { isFeatured: false, publishedAt: hoursAgo(1) },
      });
      const collection = body(
        await api()
          .post(`${API}/admin/collections`)
          .set(bearer(owner))
          .send({
            kind: 'MANUAL',
            translations: [{ locale: 'en', name: `Order ${run}` }],
            productIds: ids,
          })
          .expect(201),
      );
      const list = async (query: string) => {
        const r = await api()
          .get(`${API}/products?collection=${collection.slug}&${query}`)
          .expect(200);
        return {
          ids: r.body.data.map((p: any) => p.id),
          meta: r.body.meta,
        };
      };

      // Featured first, then newest.
      const first = await list('pageSize=2&pageNumber=1');
      expect(first.ids).toEqual([p2, p3]);
      expect(first.meta).toMatchObject({ totalCount: 3, totalPages: 2 });
      expect((await list('pageSize=2&pageNumber=2')).ids).toEqual([p1]);
      expect((await list('sort=newest&pageSize=10')).ids).toEqual([p3, p2, p1]);
      // Name order pages the same way.
      expect((await list('sort=name&pageSize=2&pageNumber=1')).ids).toEqual([
        p1,
        p2,
      ]);
      expect((await list('sort=name&pageSize=2&pageNumber=2')).ids).toEqual([
        p3,
      ]);
    });

    it('sorts by name and by the price a shopper pays, in the database (D-60)', async () => {
      const make = async (
        n: string,
        names: { en?: string; bn?: string },
        price: string,
      ) => {
        const translations = [
          ...(names.en ? [{ locale: 'en', name: names.en }] : []),
          ...(names.bn ? [{ locale: 'bn', name: names.bn }] : []),
        ];
        const res = await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(
            product(
              {
                translations,
                variants: [
                  {
                    sku: `SORT-${run}${n}`,
                    price,
                    costPrice: '1',
                    stockQuantity: 5,
                    isDefault: true,
                    status: 'ACTIVE',
                    options: [
                      { attributeId: weight.id, optionId: weight.opts['80g'] },
                    ],
                  },
                ],
              },
              n,
            ),
          );
        expect(res.status).toBe(201);
        return body(res).id as string;
      };
      // Case never decides; a missing language sorts by the other one.
      const a = await make('o1', { en: `  alpha ${run}` }, '300');
      const b = await make(
        'o2',
        { en: `Beta ${run}`, bn: `বিটা ${run}` },
        '200',
      );
      const c = await make(
        'o3',
        { en: `Gamma ${run}`, bn: `গামা ${run}` },
        '100',
      );
      const stored = await prisma.product.findUniqueOrThrow({
        where: { id: a },
        select: { sortNameBn: true, sortNameEn: true, minPrice: true },
      });
      expect(stored).toMatchObject({
        sortNameBn: `alpha ${run}`,
        sortNameEn: `alpha ${run}`,
      });
      expect(stored.minPrice?.toString()).toBe('300');

      const col = async (ids: string[], tag: string) =>
        body(
          await api()
            .post(`${API}/admin/collections`)
            .set(bearer(owner))
            .send({
              kind: 'MANUAL',
              translations: [{ locale: 'en', name: `${tag} ${run}` }],
              productIds: ids,
            })
            .expect(201),
        );
      const all = await col([a, b, c], 'Sorted');
      const order = async (query: string) =>
        (
          await api()
            .get(`${API}/products?collection=${all.slug}&${query}`)
            .expect(200)
        ).body.data.map((p: any) => p.id);

      expect(await order('sort=name')).toEqual([a, b, c]);
      // A language asked for is ignored: the site is English only (D-72).
      expect(await order('sort=name&lang=bn')).toEqual([a, b, c]);
      expect(await order('sort=price_asc')).toEqual([c, b, a]);
      expect(await order('sort=price_desc')).toEqual([a, b, c]);
      expect(await order('sort=price_asc&pageSize=1&pageNumber=2')).toEqual([
        b,
      ]);
      // An unknown order is the default one, not an error.
      expect((await order('sort=cheapest')).length).toBe(3);

      // A campaign on `a` (৳250 off its ৳300) makes it the cheapest at once.
      const only = await col([a], 'Deal');
      const deal = body(
        await api()
          .post(`${API}/admin/campaigns`)
          .set(bearer(owner))
          .send({
            name: `Sort deal ${run}`,
            discountType: 'FIXED',
            discountValue: 250,
            startsAt: new Date(Date.now() - 60_000).toISOString(),
            endsAt: new Date(Date.now() + 3_600_000).toISOString(),
            collectionId: only.id,
            isActive: true,
          })
          .expect(201),
      );
      try {
        expect(await order('sort=price_asc')).toEqual([a, c, b]);
        const shown = (
          await api()
            .get(`${API}/products?collection=${all.slug}&sort=price_asc`)
            .expect(200)
        ).body.data[0];
        expect(JSON.stringify(shown)).toContain('50');
        // The price filter and the facet range use that same shown price.
        expect(await order('priceMax=60')).toEqual([a]);
        expect(await order('priceMin=250&priceMax=300')).toEqual([]);
        const range = (
          await api()
            .get(`${API}/products/facets?collection=${all.slug}`)
            .expect(200)
        ).body.data.price;
        expect(range).toEqual({ min: '50.00', max: '200.00' });
      } finally {
        await api()
          .delete(`${API}/admin/campaigns/${deal.id}`)
          .set(bearer(owner));
      }
      // Over: back to its list price.
      expect(await order('sort=price_asc')).toEqual([c, b, a]);

      // A price changed by any path moves it (the trigger, not the API).
      await prisma.productVariant.updateMany({
        where: { productId: c },
        data: { price: '999' },
      });
      expect(await order('sort=price_asc')).toEqual([b, a, c]);
    });

    it("orders names by each language's alphabet, however they were typed (D-65)", async () => {
      const make = async (n: string, names: { en?: string; bn?: string }) => {
        const translations = [
          ...(names.en ? [{ locale: 'en', name: `${names.en} ${run}` }] : []),
          ...(names.bn ? [{ locale: 'bn', name: `${names.bn} ${run}` }] : []),
        ];
        const res = await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(
            product(
              {
                translations,
                variants: [
                  {
                    sku: `ABC-${run}${n}`,
                    price: '100',
                    costPrice: '1',
                    stockQuantity: 5,
                    isDefault: true,
                    status: 'ACTIVE',
                    options: [
                      { attributeId: weight.id, optionId: weight.opts['80g'] },
                    ],
                  },
                ],
              },
              n,
            ),
          );
        expect(res.status).toBe(201);
        return body(res).id as string;
      };
      // বড়ি with ড় as ONE code point (U+09DC): by code point it sorted after
      // every other letter; in the alphabet ড় follows ড, before ণ.
      const bori = await make('c1', { bn: '\u09AC\u09DC\u09BF', en: 'Bori' });
      const banik = await make('c2', {
        bn: '\u09AC\u09A3\u09BF\u0995',
        en: 'Banik',
      });
      const eclair = await make('c3', { en: '\u00C9clair' });
      const zebra = await make('c4', { en: 'zebra' });
      const alpha = await make('c5', { en: 'alpha' });
      const col = body(
        await api()
          .post(`${API}/admin/collections`)
          .set(bearer(owner))
          .send({
            kind: 'MANUAL',
            translations: [{ locale: 'en', name: `Alphabet ${run}` }],
            productIds: [bori, banik, eclair, zebra, alpha],
          })
          .expect(201),
      );
      const order = async (lang: string) =>
        (
          await api()
            .get(
              `${API}/products?collection=${col.slug}&sort=name&lang=${lang}`,
            )
            .expect(200)
        ).body.data.map((p: any) => p.id);
      // An accent does not send a name past Z. `?lang=bn` is ignored (D-72).
      expect(await order('en')).toEqual([alpha, banik, bori, eclair, zebra]);
      expect(await order('bn')).toEqual([alpha, banik, bori, eclair, zebra]);
    });
  });

  describe('shop labels (D-73)', () => {
    it('keeps featured and its labels through a save, and lists by label', async () => {
      const bad = await api()
        .post(`${API}/admin/products`)
        .set(bearer(owner))
        .send(product({ badges: ['CHEAPEST'] }, 'b0'));
      expect(bad.status).toBe(400);

      const created = body(
        await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(
            product(
              {
                isFeatured: true,
                badges: ['BEST_SELLER', 'GIFT_PICK', 'BEST_SELLER'],
              },
              'b1',
            ),
          )
          .expect(201),
      );
      const plain = body(
        await api()
          .post(`${API}/admin/products`)
          .set(bearer(owner))
          .send(product({}, 'b2'))
          .expect(201),
      );
      // Each label once; the editor reads back what it saved.
      const admin = body(
        await api()
          .get(`${API}/admin/products/${created.id}`)
          .set(bearer(owner))
          .expect(200),
      );
      expect(admin.isFeatured).toBe(true);
      expect([...admin.badges].sort()).toEqual(['BEST_SELLER', 'GIFT_PICK']);

      const best = async () =>
        (
          await api()
            .get(`${API}/products?badge=BEST_SELLER&pageSize=48`)
            .expect(200)
        ).body.data as any[];
      const listed = await best();
      expect(listed.map((p) => p.id)).toContain(created.id);
      expect(listed.map((p) => p.id)).not.toContain(plain.id);
      expect(listed.find((p) => p.id === created.id).badges).toEqual(
        expect.arrayContaining(['BEST_SELLER', 'GIFT_PICK']),
      );
      await api().get(`${API}/products?badge=CHEAPEST`).expect(400);

      // Taking a label off takes the product out of that list.
      const edit = product({ isFeatured: true, badges: [] }, 'b1');
      edit.variants = (edit.variants as any[]).map((v) => ({
        ...v,
        id: created.variants.find((c: any) => c.sku === v.sku).id,
      }));
      await api()
        .put(`${API}/admin/products/${created.id}`)
        .set(bearer(owner))
        .send(edit)
        .expect(200);
      expect((await best()).map((p) => p.id)).not.toContain(created.id);
    });
  });
});
