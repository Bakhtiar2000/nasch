import { randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('product questions (e2e, D-90)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const makeProduct = async (status: 'ACTIVE' | 'DRAFT' = 'ACTIVE') => {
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
        status,
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 300,
            stockQuantity: 20,
            isDefault: true,
          },
        },
      },
    });
    return { slug, id: p.id };
  };

  const register = async (fullName = 'Nadia Karim') => {
    const phone = freshPhone();
    const res = await api()
      .post(`${API}/auth/register`)
      .send({ fullName, phone, password: 'Sweet-Treats-9' })
      .expect(201);
    return { token: data(res).accessToken as string, phone };
  };

  const ask = (slug: string, token: string, question: string) =>
    api()
      .post(`${API}/products/${slug}/questions`)
      .set(bearer(token))
      .send({ question });

  const publicList = async (slug: string) =>
    data(await api().get(`${API}/products/${slug}/questions`).expect(200)) as {
      id: string;
      question: string;
      answer: string;
      askedBy: string | null;
    }[];

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('waits for staff, shows once answered, and tells the asker once', async () => {
    const p = await makeProduct();
    const a = await register('Nadia Karim');
    const asked = data(
      await ask(p.slug, a.token, '  Does this contain hazelnuts?  ').expect(
        201,
      ),
    );
    expect(asked).toMatchObject({
      question: 'Does this contain hazelnuts?',
      status: 'PENDING',
    });
    expect(await publicList(p.slug)).toEqual([]);
    const mine = data(
      await api()
        .get(`${API}/products/${p.slug}/questions/mine`)
        .set(bearer(a.token))
        .expect(200),
    );
    expect(mine.map((q: { id: string }) => q.id)).toEqual([asked.id]);

    await api()
      .post(`${API}/admin/questions/${asked.id}/answer`)
      .set(bearer(owner))
      .send({ answer: 'Yes, roasted hazelnuts from Piedmont.' })
      .expect(200);
    const shown = await publicList(p.slug);
    expect(shown).toEqual([
      expect.objectContaining({
        id: asked.id,
        answer: 'Yes, roasted hazelnuts from Piedmont.',
        askedBy: 'Nadia K.',
      }),
    ]);
    // Never the asker's phone or full name in public.
    expect(JSON.stringify(shown)).not.toContain(a.phone.slice(-8));
    expect(JSON.stringify(shown)).not.toContain('Karim');

    // Editing the answer does not message the customer again.
    await api()
      .post(`${API}/admin/questions/${asked.id}/answer`)
      .set(bearer(owner))
      .send({ answer: 'Yes: roasted hazelnuts.' })
      .expect(200);
    const sent = await prisma.notification.findMany({
      where: { dedupeKey: { startsWith: `question:${asked.id}:` } },
    });
    expect(sent).toHaveLength(1);
    const asker = await prisma.user.findFirstOrThrow({
      where: { questions: { some: { id: asked.id } } },
      select: { phone: true },
    });
    expect(sent[0]).toMatchObject({
      channel: 'SMS',
      recipient: asker.phone,
      template: 'QUESTION_ANSWERED',
    });
    expect((await publicList(p.slug))[0].answer).toBe(
      'Yes: roasted hazelnuts.',
    );

    // Hidden leaves the page; the customer's words were never changed.
    await api()
      .post(`${API}/admin/questions/${asked.id}/hide`)
      .set(bearer(owner))
      .expect(200);
    expect(await publicList(p.slug)).toEqual([]);
    const row = await prisma.productQuestion.findUniqueOrThrow({
      where: { id: asked.id },
    });
    expect(row.question).toBe('Does this contain hazelnuts?');
    await api()
      .post(`${API}/admin/questions/${asked.id}/hide`)
      .set(bearer(owner))
      .expect(409);
  });

  it('shows entries staff wrote first, at once', async () => {
    const p = await makeProduct();
    const a = await register('Rafi Ahmed');
    const q = data(
      await ask(p.slug, a.token, 'Can it travel to Sylhet?').expect(201),
    );
    await api()
      .post(`${API}/admin/questions/${q.id}/answer`)
      .set(bearer(owner))
      .send({ answer: 'Yes, packed with ice.' })
      .expect(200);
    await api()
      .post(`${API}/admin/questions`)
      .set(bearer(owner))
      .send({
        productId: p.id,
        question: 'How should I store it?',
        answer: 'Cool and dry, 16–18 °C, away from sunlight.',
      })
      .expect(201);
    const list = await publicList(p.slug);
    expect(list.map((x) => x.question)).toEqual([
      'How should I store it?',
      'Can it travel to Sylhet?',
    ]);
    expect(list[0].askedBy).toBeNull();
    const consoleList = await api()
      .get(`${API}/admin/questions`)
      .query({ productId: p.id })
      .set(bearer(owner))
      .expect(200);
    expect(consoleList.body.meta.totalCount).toBe(2);
    expect(
      consoleList.body.data.find((x: { askedBy: string | null }) => x.askedBy),
    ).toMatchObject({ askedBy: 'Rafi Ahmed' });
  });

  it('limits waiting questions and refuses drafts, strangers and non-staff', async () => {
    const p = await makeProduct();
    const draft = await makeProduct('DRAFT');
    const a = await register();
    await ask(draft.slug, a.token, 'Is this ready to order?').expect(404);
    await api()
      .post(`${API}/products/${p.slug}/questions`)
      .send({ question: 'No session at all here?' })
      .expect(401);
    await ask(p.slug, a.token, 'Short?').expect(400);
    for (let i = 0; i < 5; i++)
      await ask(p.slug, a.token, `Question number ${i} please?`).expect(201);
    const sixth = await ask(p.slug, a.token, 'One more question please?');
    expect(sixth.status).toBe(429);
    await api().get(`${API}/admin/questions`).set(bearer(a.token)).expect(403);
    await api()
      .post(`${API}/admin/questions/${randomUUID()}/answer`)
      .set(bearer(owner))
      .send({ answer: 'Nothing here.' })
      .expect(404);
  });
});
