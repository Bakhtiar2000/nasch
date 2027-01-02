import { randomBytes } from 'crypto';
import { dhakaDate } from '../src/common/dhaka-time';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

const BROWSER =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

/**
 * D-117: what Coco knows when he greets someone — a guest's own order by its
 * browser, an account's orders, name and occasions — his greeting events and
 * report, and the console's switches for him.
 */
describe("Coco's journey (e2e)", () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  let slug: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const hex = (n: number) => randomBytes(n).toString('hex');

  const guestFacts = (visitorId: string, status = 200) =>
    api().post(`${API}/journey/guest`).send({ visitorId }).expect(status);

  const deliver = async (orderNumber: string) => {
    const o = await prisma.order.update({
      where: { orderNumber },
      data: { status: 'DELIVERED' },
    });
    await prisma.orderEvent.create({
      data: {
        orderId: o.id,
        type: 'STATUS_CHANGED',
        fromStatus: 'OUT_FOR_DELIVERY',
        toStatus: 'DELIVERED',
        actorType: 'SYSTEM',
      },
    });
  };

  const order = async (
    who: { token?: string; cart?: string },
    name: string,
    phone: string,
    visitorId?: string,
  ) => {
    const auth = who.token
      ? bearer(who.token)
      : { 'x-cart-token': who.cart as string };
    await api()
      .post(`${API}/cart/items`)
      .set(auth)
      .send({ variantId, quantity: 1 })
      .expect(201);
    return data(
      await api()
        .post(`${API}/orders`)
        .set(auth)
        .set('Idempotency-Key', hex(12))
        .send({
          customerName: name,
          customerPhone: phone,
          address: { recipientName: name, phone, thanaId, line1: 'House 9' },
          paymentMethod: 'COD',
          ...(visitorId
            ? { attribution: { visitorId, sessionId: hex(16) } }
            : {}),
        })
        .expect(201),
    ) as { orderNumber: string };
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const v = await prisma.productVariant.findFirstOrThrow({
      where: {
        stockQuantity: { gt: 10 },
        status: 'ACTIVE',
        product: { status: 'ACTIVE', fulfilmentMode: 'STOCKED' },
      },
      include: { product: true },
    });
    variantId = v.id;
    slug = v.product.slug;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('a guest browser', () => {
    it('knows nothing about a browser that placed no order', async () => {
      expect(data(await guestFacts(hex(16)))).toEqual({
        name: null,
        orders: 0,
        active: null,
        delivered: null,
        occasion: null,
      });
    });

    it('refuses anything but a visitor id', async () => {
      await guestFacts('not-an-id', 400);
    });

    it('follows its own order: placed, on its way, held, delivered', async () => {
      const browser = hex(16);
      const name = `Guest Coco ${hex(2)}`;
      const { orderNumber } = await order(
        { cart: hex(32) },
        name,
        freshPhone(),
        browser,
      );
      expect(data(await guestFacts(browser))).toEqual({
        name: null,
        orders: 1,
        active: { number: orderNumber, stage: 'placed' },
        delivered: null,
        occasion: null,
      });

      await prisma.order.update({
        where: { orderNumber },
        data: { status: 'SHIPPED' },
      });
      expect(data(await guestFacts(browser)).active).toEqual({
        number: orderNumber,
        stage: 'onTheWay',
      });

      // A held order is being checked: Coco says nothing about it.
      const staff = await prisma.user.findFirstOrThrow({
        where: { role: 'OWNER' },
      });
      await prisma.order.update({
        where: { orderNumber },
        data: {
          status: 'CONFIRMED',
          heldAt: new Date(),
          holdReason: 'Address check',
          heldById: staff.id,
        },
      });
      expect(data(await guestFacts(browser)).active).toBeNull();

      await prisma.order.update({
        where: { orderNumber },
        data: { heldAt: null, holdReason: null, heldById: null },
      });
      await deliver(orderNumber);
      expect(data(await guestFacts(browser))).toEqual({
        name: null,
        orders: 1,
        active: null,
        // A guest is only asked how it was: reviews need an account.
        delivered: { number: orderNumber, review: null },
        occasion: null,
      });
    });
  });

  describe('a signed-in account', () => {
    it('needs a token', async () => {
      await api().get(`${API}/journey/me`).expect(401);
    });

    it('knows its name, orders, a near occasion and what to review', async () => {
      const fullName = `Ayesha Coco${hex(2)}`;
      const reg = data(
        await api()
          .post(`${API}/auth/register`)
          .send({ fullName, phone: freshPhone(), password: 'Sweet-Treats-9' })
          .expect(201),
      );
      const t = reg.accessToken as string;
      const phone = data(await api().get(`${API}/users/me`).set(bearer(t)))
        .phone as string;

      expect(data(await api().get(`${API}/journey/me`).set(bearer(t)))).toEqual(
        {
          name: 'Ayesha',
          orders: 0,
          active: null,
          delivered: null,
          occasion: null,
        },
      );

      const { orderNumber } = await order({ token: t }, fullName, phone);
      const in3 = dhakaDate(new Date(Date.now() + 3 * 86_400_000));
      await api()
        .post(`${API}/users/me/occasions`)
        .set(bearer(t))
        .send({
          label: "Mum's birthday",
          month: Number(in3.slice(5, 7)),
          day: Number(in3.slice(8, 10)),
          daysBefore: 5,
          consent: true,
        })
        .expect(201);

      let facts = data(await api().get(`${API}/journey/me`).set(bearer(t)));
      expect(facts).toMatchObject({
        name: 'Ayesha',
        orders: 1,
        active: { number: orderNumber, stage: 'placed' },
        occasion: { label: "Mum's birthday", days: 3 },
      });

      await deliver(orderNumber);
      facts = data(await api().get(`${API}/journey/me`).set(bearer(t)));
      expect(facts.active).toBeNull();
      expect(facts.delivered).toEqual({ number: orderNumber, review: slug });
    });
  });

  it("counts Coco's greetings per kind, for staff only", async () => {
    const stage = `e2e-${hex(3)}`;
    const visitorId = hex(16);
    await api()
      .post(`${API}/events`)
      .set('User-Agent', BROWSER)
      .send({
        visitorId,
        sessionId: hex(16),
        events: [
          { name: 'coco_shown', listName: stage },
          { name: 'coco_shown', listName: stage },
          { name: 'coco_clicked', listName: stage },
          { name: 'coco_hushed', listName: stage },
        ],
      })
      .expect(202);
    const today = dhakaDate(new Date());
    const report = data(
      await api()
        .get(`${API}/admin/reports/coco`)
        .query({ from: today, to: today })
        .set(bearer(owner))
        .expect(200),
    );
    expect(
      report.stages.find((s: { stage: string }) => s.stage === stage),
    ).toEqual({
      stage,
      shown: 2,
      clicked: 1,
      hushed: 1,
      clickRate: 0.5,
      hushRate: 0.5,
    });

    const customer = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Not Staff',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    await api()
      .get(`${API}/admin/reports/coco`)
      .set(bearer(customer))
      .expect(403);
  });

  it('lets staff switch his lines and set a festival greeting, days checked', async () => {
    const patch = (values: object, status = 200) =>
      api()
        .patch(`${API}/settings`)
        .set(bearer(owner))
        .send({ values })
        .expect(status);
    await patch({ 'coco.greetingFrom': '2027-02-30' }, 400);
    await patch({ 'coco.greetingFrom': 'next Friday' }, 400);
    await patch({
      'coco.greetingText': 'Eid Mubarak! 🌙',
      'coco.greetingFrom': '2027-03-19',
      'coco.greetingTo': '2027-03-22',
      'coco.basket': false,
    });
    const pub = data(await api().get(`${API}/settings/public`).expect(200));
    expect(pub).toMatchObject({
      'coco.greetingText': 'Eid Mubarak! 🌙',
      'coco.greetingFrom': '2027-03-19',
      'coco.greetingTo': '2027-03-22',
      'coco.basket': false,
      'coco.orderUpdates': true,
    });
    await patch({
      'coco.greetingText': null,
      'coco.greetingFrom': null,
      'coco.greetingTo': null,
      'coco.basket': null,
    });
  });
});
