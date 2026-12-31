import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('lots, purchases and stock takes (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let supplierId: string;
  const api = () => ctx.http();
  const hex = (n = 32) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const day = (offset: number) =>
    new Date(Date.now() + 6 * 3_600_000 + offset * 86_400_000)
      .toISOString()
      .slice(0, 10);

  const makeVariant = async (stock: number, trackBatches = true) => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `fixture-${hex(5)}`;
    const p = await prisma.product.create({
      data: {
        slug,
        categoryId: cat.id,
        productTypeId: type.id,
        status: 'ACTIVE',
        trackBatches,
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 250,
            stockQuantity: stock,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    return p.variants[0].id;
  };

  const variant = (id: string) =>
    prisma.productVariant.findUniqueOrThrow({
      where: { id },
      select: { stockQuantity: true, costPrice: true, sku: true },
    });
  const lots = (variantId: string) =>
    prisma.inventoryBatch.findMany({
      where: { variantId },
      orderBy: { expiresOn: 'asc' },
    });

  const buy = async (variantId: string, quantity: number) => {
    const tok = hex();
    await api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', tok)
      .send({ variantId, quantity })
      .expect(201);
    const orderPhone = freshPhone();
    return api()
      .post(`${API}/orders`)
      .set('x-cart-token', tok)
      .set('Idempotency-Key', hex(12))
      .send({
        customerName: 'Ayesha Rahman',
        customerPhone: orderPhone,
        address: {
          recipientName: 'Ayesha',
          phone: orderPhone,
          thanaId,
          line1: 'House 12, Road 5',
        },
        paymentMethod: 'COD',
      });
  };

  /** Await a purchase attempt and check its status. */
  const bought = async (
    attempt: Promise<{
      status: number;
      body: { data: unknown; message?: string };
    }>,
    status: number,
  ) => {
    const res = await attempt;
    expect({ status: res.status, message: res.body.message }).toEqual(
      expect.objectContaining({ status }),
    );
    return res;
  };

  const receive = (items: object[]) =>
    api()
      .post(`${API}/admin/purchases`)
      .set(bearer(owner))
      .send({ supplierId, invoiceNumber: 'INV-77', items });

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    if (!(await prisma.shippingRate.findFirst({ where: { scope: 'DEFAULT' } })))
      await api()
        .post(`${API}/admin/shipping-rates`)
        .set(bearer(owner))
        .send({ scope: 'DEFAULT', fee: 100 })
        .expect(201);
    supplierId = data(
      await api()
        .post(`${API}/admin/suppliers`)
        .set(bearer(owner))
        .send({ name: `Cocoa Traders ${hex(3)}`, phone: '029876543' })
        .expect(201),
    ).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('receives a delivery into lots, stock, the ledger and an average cost', async () => {
    const v = await makeVariant(0);
    await receive([{ variantId: v, quantity: 3, unitCost: '100' }]).expect(400); // no expiry
    const p = data(
      await receive([
        {
          variantId: v,
          quantity: 3,
          unitCost: '100',
          batchNumber: 'A',
          expiresOn: day(10),
        },
        {
          variantId: v,
          quantity: 2,
          unitCost: '130',
          batchNumber: 'B',
          expiresOn: day(3),
        },
      ]).expect(201),
    );
    expect(p.reference).toMatch(/^PUR-\d+$/);
    expect(p.totalCost).toBe('560');
    const after = await variant(v);
    expect(after.stockQuantity).toBe(5);
    expect(after.costPrice?.toString()).toBe('112');
    expect((await lots(v)).map((l) => [l.batchNumber, l.remaining])).toEqual([
      ['B', 2],
      ['A', 3],
    ]);
    expect(
      await prisma.stockMovement.count({
        where: { variantId: v, type: 'PURCHASE' },
      }),
    ).toBe(2);
    // A purchase is a record of fact.
    await expect(
      prisma.purchaseRecord.update({
        where: { id: p.id },
        data: { notes: 'x' },
      }),
    ).rejects.toThrow(/append-only/);
  });

  it('sells first-expiry-first-out and gives lots back on cancel', async () => {
    const v = await makeVariant(0);
    await receive([
      {
        variantId: v,
        quantity: 3,
        unitCost: '100',
        batchNumber: 'A',
        expiresOn: day(10),
      },
      {
        variantId: v,
        quantity: 2,
        unitCost: '100',
        batchNumber: 'B',
        expiresOn: day(3),
      },
    ]).expect(201);
    const o = data(await bought(buy(v, 3), 201));
    expect((await lots(v)).map((l) => [l.batchNumber, l.remaining])).toEqual([
      ['B', 0],
      ['A', 2],
    ]);
    const alloc = await prisma.batchAllocation.findMany({
      where: { orderId: o.id },
    });
    expect(alloc.map((a) => a.quantity).sort()).toEqual([1, 2]);
    await api()
      .patch(`${API}/admin/orders/${o.id}/status`)
      .set(bearer(owner))
      .send({ status: 'REJECTED', note: 'Out of delivery area' })
      .expect(200);
    expect((await lots(v)).map((l) => l.remaining)).toEqual([2, 3]);
    expect((await variant(v)).stockQuantity).toBe(5);
  });

  it('never sells an expired lot, and writes one off', async () => {
    const v = await makeVariant(2);
    const lot = await prisma.inventoryBatch.create({
      data: {
        variantId: v,
        batchNumber: 'OLD',
        expiresOn: new Date(`${day(-1)}T00:00:00Z`),
        received: 2,
        remaining: 2,
      },
    });
    await bought(buy(v, 1), 409);
    expect((await variant(v)).stockQuantity).toBe(2);
    const listed = data(
      await api()
        .get(`${API}/admin/inventory/batches`)
        .query({ variantId: v, expiringWithinDays: 7 })
        .set(bearer(owner))
        .expect(200),
    );
    expect(listed).toEqual([
      expect.objectContaining({
        id: lot.id,
        expired: true,
        daysLeft: -1,
        remaining: 2,
      }),
    ]);
    const off = (quantity: number) =>
      api()
        .post(`${API}/admin/inventory/batches/${lot.id}/write-off`)
        .set(bearer(owner))
        .send({ quantity, type: 'EXPIRY', reason: 'Past best before' });
    await off(3).expect(409);
    await off(2).expect(200);
    expect((await variant(v)).stockQuantity).toBe(0);
    expect((await lots(v))[0].remaining).toBe(0);
    const m = await prisma.stockMovement.findFirstOrThrow({
      where: { variantId: v, type: 'EXPIRY' },
    });
    expect(m.quantity).toBe(-2);
  });

  it('keeps lots within stock, at the database and on a manual count down', async () => {
    const v = await makeVariant(0);
    await receive([
      { variantId: v, quantity: 3, unitCost: '90', expiresOn: day(20) },
      { variantId: v, quantity: 2, unitCost: '90', expiresOn: day(5) },
    ]).expect(201);
    // The deferred trigger refuses stock below what the lots hold.
    await expect(
      prisma.productVariant.update({
        where: { id: v },
        data: { stockQuantity: 1 },
      }),
    ).rejects.toThrow(/Lots of variant/);
    await api()
      .post(`${API}/admin/inventory/${v}/adjust`)
      .set(bearer(owner))
      .send({ expected: 5, delta: -4, reason: 'Dropped a tray' })
      .expect(200);
    expect((await variant(v)).stockQuantity).toBe(1);
    expect((await lots(v)).reduce((n, l) => n + l.remaining, 0)).toBe(1);
    // Soonest expiry went first, so the later lot keeps the last unit.
    expect((await lots(v)).map((l) => l.remaining)).toEqual([0, 1]);
  });

  describe('stock take', () => {
    const take = (path = '', body?: object, method: 'post' | 'put' = 'post') =>
      api()
        [method](`${API}/admin/stock-takes${path}`)
        .set(bearer(owner))
        .send(body);

    it('applies counted lines all-or-none, against the figure they were counted on', async () => {
      const a = await makeVariant(4, false);
      const b = await makeVariant(6, false);
      const t = data(
        await take('', { variantIds: [a, b], note: 'Shelf A' }).expect(201),
      );
      expect(t.lines).toHaveLength(2);
      await take(
        `/${t.id}/counts`,
        { lines: [{ variantId: a, counted: 7 }] },
        'put',
      ).expect(200);
      await take(
        `/${t.id}/counts`,
        { lines: [{ variantId: b, counted: 5 }] },
        'put',
      ).expect(200);
      // b sells one after it was counted: nothing may apply.
      await bought(buy(b, 1), 201);
      const refused = await take(`/${t.id}/commit`).expect(409);
      expect(refused.body.message).toContain((await variant(b)).sku);
      expect((await variant(a)).stockQuantity).toBe(4);
      expect(
        data(
          await api()
            .get(`${API}/admin/stock-takes/${t.id}`)
            .set(bearer(owner)),
        ).status,
      ).toBe('OPEN');
      // Recount b, then it applies.
      await take(
        `/${t.id}/counts`,
        { lines: [{ variantId: b, counted: 5 }] },
        'put',
      ).expect(200);
      const done = data(await take(`/${t.id}/commit`).expect(200));
      expect(done.status).toBe('COMMITTED');
      expect((await variant(a)).stockQuantity).toBe(7);
      expect((await variant(b)).stockQuantity).toBe(5);
      const moves = await prisma.stockMovement.findMany({
        where: { variantId: { in: [a, b] }, type: 'STOCK_TAKE' },
      });
      expect(moves.map((m) => m.quantity)).toEqual([3]); // b matched its recount
      await take(`/${t.id}/commit`).expect(409);
      await take(
        `/${t.id}/counts`,
        { lines: [{ variantId: a, counted: 1 }] },
        'put',
      ).expect(409);
    });

    it('cancels, and refuses items that are not on the take', async () => {
      const a = await makeVariant(2, false);
      const other = await makeVariant(2, false);
      const t = data(await take('', { variantIds: [a] }).expect(201));
      await take(
        `/${t.id}/counts`,
        { lines: [{ variantId: other, counted: 1 }] },
        'put',
      ).expect(400);
      expect(data(await take(`/${t.id}/cancel`).expect(200)).status).toBe(
        'CANCELLED',
      );
      await take(`/${t.id}/commit`).expect(409);
    });
  });

  it('keeps purchases (and their costs) to staff who may see costs', async () => {
    const res = await api()
      .post(`${API}/auth/register`)
      .send({
        fullName: 'Nadia Karim',
        phone: freshPhone(),
        password: 'Sweet-Treats-9',
      })
      .expect(201);
    const user = data(res).accessToken as string;
    await api().get(`${API}/admin/purchases`).set(bearer(user)).expect(403);
    await api().get(`${API}/admin/suppliers`).set(bearer(user)).expect(403);
    await api().get(`${API}/admin/stock-takes`).set(bearer(user)).expect(403);
    const list = await api()
      .get(`${API}/admin/purchases`)
      .set(bearer(owner))
      .expect(200);
    expect(list.body.meta.totalCount).toBeGreaterThan(0);
  });
});
