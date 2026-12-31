import { PrismaService } from '../src/prisma/prisma.service';
import { OccasionService } from '../src/main/occasion/occasion.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  type E2eContext,
} from './e2e-app';

describe('occasion reminders (e2e, D-100)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let occasions: OccasionService;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const register = async () => {
    const phone = freshPhone();
    const res = await api()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Nadia Karim', phone, password: 'Sweet-Treats-9' })
      .expect(201);
    return { token: data(res).accessToken as string, phone };
  };

  const add = (token: string, body: Record<string, unknown>) =>
    api()
      .post(`${API}/users/me/occasions`)
      .set(bearer(token))
      .send({
        label: "Amma's birthday",
        month: 3,
        day: 14,
        consent: true,
        ...body,
      });

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    occasions = ctx.app.get(OccasionService);
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('keeps a customer’s own reminders, with consent and a real day', async () => {
    const a = await register();
    const b = await register();
    await api().get(`${API}/users/me/occasions`).expect(401);
    await add(a.token, { consent: false }).expect(400);
    await add(a.token, { month: 4, day: 31 }).expect(400);
    await add(a.token, { daysBefore: 30 }).expect(400);

    const made = data(
      await add(a.token, { label: '  Amma’s   birthday ' }).expect(201),
    );
    expect(made).toMatchObject({
      label: 'Amma’s birthday',
      month: 3,
      day: 14,
      daysBefore: 5,
    });
    const row = await prisma.occasionReminder.findUniqueOrThrow({
      where: { id: made.id },
    });
    expect(row.consentedAt).toBeInstanceOf(Date);

    const list = data(
      await api()
        .get(`${API}/users/me/occasions`)
        .set(bearer(a.token))
        .expect(200),
    );
    expect(list.map((o: { id: string }) => o.id)).toEqual([made.id]);
    expect(
      data(
        await api()
          .get(`${API}/users/me/occasions`)
          .set(bearer(b.token))
          .expect(200),
      ),
    ).toEqual([]);

    // Someone else's reminder is not found, not deleted.
    await api()
      .delete(`${API}/users/me/occasions/${made.id}`)
      .set(bearer(b.token))
      .expect(404);
    await api()
      .delete(`${API}/users/me/occasions/${made.id}`)
      .set(bearer(a.token))
      .expect(200);
    expect(
      await prisma.occasionReminder.count({ where: { id: made.id } }),
    ).toBe(0);
  });

  it('caps an account at ten reminders', async () => {
    const a = await register();
    for (let i = 1; i <= 10; i++)
      await add(a.token, { label: `Day ${i}`, day: i }).expect(201);
    await add(a.token, { label: 'One too many', day: 20 }).expect(409);
  });

  it('texts a reminder once, a few days before the day', async () => {
    const a = await register();
    const made = data(
      await add(a.token, { month: 1, day: 2, daysBefore: 5 }).expect(201),
    );
    const key = `occasion:${made.id}:2027`;

    // 26 December 2026 in Dhaka: seven days early, not yet due.
    await occasions.sweep(new Date('2026-12-26T06:00:00Z'));
    expect(await prisma.notification.count({ where: { dedupeKey: key } })).toBe(
      0,
    );

    // 29 December: due, for the coming year.
    await occasions.sweep(new Date('2026-12-29T06:00:00Z'));
    const sent = await prisma.notification.findMany({
      where: { dedupeKey: key },
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      channel: 'SMS',
      template: 'OCCASION_REMINDER',
      recipient: `+880${a.phone.slice(1)}`,
    });
    expect(
      (
        await prisma.occasionReminder.findUniqueOrThrow({
          where: { id: made.id },
        })
      ).lastSentYear,
    ).toBe(2027);

    // Later sweeps that year send nothing more.
    await occasions.sweep(new Date('2026-12-31T06:00:00Z'));
    expect(await prisma.notification.count({ where: { dedupeKey: key } })).toBe(
      1,
    );
  });
});
