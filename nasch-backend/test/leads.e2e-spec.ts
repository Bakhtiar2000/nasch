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

describe('leads and inquiries (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let ownerId: string;
  let thanaId: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const admin = (path: string) => `${API}/admin/leads${path}`;

  const inquiry = (over: object = {}) => ({
    topic: 'CUSTOM_CAKE',
    name: 'Nadia Karim',
    phone: freshPhone(),
    message: 'A three-tier cake for 80 guests, chocolate and hazelnut.',
    eventDate: '2027-02-14',
    quantity: 1,
    budget: '12000',
    ...over,
  });

  /** A real order to convert a lead into. */
  const placeOrder = async () => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `fixture-${randomBytes(5).toString('hex')}`;
    const p = await prisma.product.create({
      data: {
        slug,
        categoryId: cat.id,
        productTypeId: type.id,
        status: 'ACTIVE',
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 900,
            stockQuantity: 10,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    const token = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Nadia Karim',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    await api()
      .post(`${API}/cart/items`)
      .set(bearer(token))
      .send({ variantId: p.variants[0].id, quantity: 1 })
      .expect(201);
    const orderPhone = freshPhone();
    const o = data(
      await api()
        .post(`${API}/orders`)
        .set(bearer(token))
        .set('Idempotency-Key', randomBytes(12).toString('hex'))
        .send({
          customerName: 'Nadia Karim',
          customerPhone: orderPhone,
          address: {
            recipientName: 'Nadia',
            phone: orderPhone,
            thanaId,
            line1: 'House 12, Road 5',
          },
          paymentMethod: 'COD',
        })
        .expect(201),
    );
    return o as { id: string; orderNumber: string };
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    ownerId = data(
      await api().get(`${API}/users/me`).set(bearer(owner)).expect(200),
    ).id;
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('captures, assigns, follows up and converts a website inquiry', async () => {
    const body = inquiry();
    const sent = data(
      await api().post(`${API}/inquiries`).send(body).expect(201),
    );
    expect(sent.reference).toMatch(/^L-\d+$/);
    // The same person writing again about the same thing joins the open lead.
    const again = data(
      await api()
        .post(`${API}/inquiries`)
        .send({
          ...body,
          phone: `+88${body.phone}`,
          message: 'Also: no nuts on the top tier please.',
        })
        .expect(201),
    );
    expect(again.reference).toBe(sent.reference);

    const found = await api()
      .get(admin(''))
      .query({ q: sent.reference })
      .set(bearer(owner))
      .expect(200);
    expect(found.body.meta.totalCount).toBe(1);
    const lead = found.body.data[0];
    expect(lead).toMatchObject({
      status: 'NEW',
      source: 'WEBSITE',
      budget: '12000',
      phone: `+88${body.phone}`,
    });

    await api()
      .post(admin(`/${lead.id}/assign`))
      .set(bearer(owner))
      .send({ userId: ownerId })
      .expect(200);
    await api()
      .patch(admin(`/${lead.id}/status`))
      .set(bearer(owner))
      .send({ status: 'CONTACTED', note: 'Called, sending designs' })
      .expect(200);
    // Picking CONVERTED by hand is refused; it comes from linking an order.
    await api()
      .patch(admin(`/${lead.id}/status`))
      .set(bearer(owner))
      .send({ status: 'CONVERTED' })
      .expect(400);
    const past = new Date(Date.now() - 3_600_000).toISOString();
    const noted = data(
      await api()
        .post(admin(`/${lead.id}/notes`))
        .set(bearer(owner))
        .send({
          type: 'CALL',
          note: 'Wants a tasting first',
          nextFollowUpAt: past,
        })
        .expect(200),
    );
    expect(noted.overdue).toBe(true);
    const mine = await api()
      .get(admin(''))
      .query({ mine: 'true', overdue: 'true' })
      .set(bearer(owner))
      .expect(200);
    expect(mine.body.data.map((l: any) => l.id)).toContain(lead.id);

    const order = await placeOrder();
    await api()
      .post(admin(`/${lead.id}/convert`))
      .set(bearer(owner))
      .send({ orderNumber: 'NO-SUCH-ORDER' })
      .expect(404);
    const done = data(
      await api()
        .post(admin(`/${lead.id}/convert`))
        .set(bearer(owner))
        .send({ orderNumber: order.orderNumber })
        .expect(200),
    );
    expect(done).toMatchObject({
      status: 'CONVERTED',
      overdue: false,
      nextFollowUpAt: null,
      order: { orderNumber: order.orderNumber },
      nextStatuses: [],
    });
    expect(done.activities.map((a: any) => a.type)).toEqual([
      'CREATED',
      'MESSAGE',
      'ASSIGNED',
      'STATUS',
      'CALL',
      'FOLLOW_UP',
      'CONVERTED',
    ]);
    expect(done.activities.at(-1).actor).toBeTruthy();

    // One order closes one lead.
    const other = data(
      await api().post(`${API}/inquiries`).send(inquiry()).expect(201),
    );
    const otherId = (
      await prisma.lead.findUniqueOrThrow({
        where: { number: Number(other.reference.slice(2)) },
      })
    ).id;
    await api()
      .post(admin(`/${otherId}/convert`))
      .set(bearer(owner))
      .send({ orderNumber: order.orderNumber })
      .expect(409);

    // History is never rewritten.
    await expect(
      prisma.leadActivity.updateMany({
        where: { leadId: lead.id },
        data: { note: 'edited' },
      }),
    ).rejects.toThrow(/append-only/);
  });

  it('drops bot submissions and checks what people send', async () => {
    const phone = freshPhone();
    await api()
      .post(`${API}/inquiries`)
      .send(inquiry({ phone, website: 'http://spam.example' }))
      .expect(201);
    expect(await prisma.lead.count({ where: { phone: `+88${phone}` } })).toBe(
      0,
    );
    await api()
      .post(`${API}/inquiries`)
      .send(inquiry({ phone: '12345' }))
      .expect(400);
    await api()
      .post(`${API}/inquiries`)
      .send(inquiry({ message: 'hi' }))
      .expect(400);
    await api()
      .post(`${API}/inquiries`)
      .send(inquiry({ budget: '12.345' }))
      .expect(400);
  });

  it('needs a reason to close a lead as lost, and leads only go to staff who can work them', async () => {
    const created = data(
      await api()
        .post(admin(''))
        .set(bearer(owner))
        .send({ ...inquiry({ topic: 'CORPORATE_GIFTING' }), source: 'PHONE' })
        .expect(201),
    );
    expect(created).toMatchObject({ source: 'PHONE', assignedToId: ownerId });
    await api()
      .patch(admin(`/${created.id}/status`))
      .set(bearer(owner))
      .send({ status: 'LOST' })
      .expect(400);
    const lost = data(
      await api()
        .patch(admin(`/${created.id}/status`))
        .set(bearer(owner))
        .send({ status: 'LOST', lostReason: 'Went with another bakery' })
        .expect(200),
    );
    expect(lost).toMatchObject({ status: 'LOST', nextStatuses: ['CONTACTED'] });
    await api()
      .post(admin(`/${created.id}/convert`))
      .set(bearer(owner))
      .send({ orderNumber: 'X-1' })
      .expect(409);

    const customer = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Rafiq Islam',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    );
    await api()
      .post(admin(`/${created.id}/assign`))
      .set(bearer(owner))
      .send({
        userId: data(
          await api()
            .get(`${API}/users/me`)
            .set(bearer(customer.accessToken))
            .expect(200),
        ).id,
      })
      .expect(400);
    await api().get(admin('')).set(bearer(customer.accessToken)).expect(403);
    await api().get(admin('/summary')).set(bearer(owner)).expect(200);
    const who = data(
      await api().get(admin('/assignees')).set(bearer(owner)).expect(200),
    );
    expect(who.map((u: any) => u.id)).toContain(ownerId);
    expect(JSON.stringify(who)).not.toContain('Rafiq');
  });
});
