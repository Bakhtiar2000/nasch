import { randomBytes } from 'crypto';
import { ConsentService } from '../src/main/consent/consent.service';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('newsletter and marketing consent (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let consent: ConsentService;
  let owner: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const email = () => `Sub.${randomBytes(4).toString('hex')}@Example.com`;

  /** The token from the newest confirmation email to this address. */
  const confirmToken = async (address: string) => {
    const n = await prisma.notification.findFirstOrThrow({
      where: { template: 'NEWSLETTER_CONFIRM', recipient: address },
      orderBy: { createdAt: 'desc' },
    });
    return new URL((n.data as { link: string }).link).searchParams.get('t')!;
  };
  const mails = (address: string) =>
    prisma.notification.count({
      where: { template: 'NEWSLETTER_CONFIRM', recipient: address },
    });
  const rows = (address: string) =>
    prisma.marketingConsent.findMany({
      where: { channel: 'EMAIL', subject: address },
      orderBy: { seq: 'asc' },
    });

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    consent = ctx.app.get(ConsentService);
    owner = await ownerToken(ctx);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('subscribes only after the emailed link is confirmed, and unsubscribes by the signed link', async () => {
    const raw = email();
    const address = raw.toLowerCase();
    await api()
      .post(`${API}/newsletter/subscribe`)
      .send({ email: raw })
      .expect(200);
    expect(await mails(address)).toBe(1);
    expect(await consent.canSend('EMAIL', address)).toBe(false);

    const token = await confirmToken(address);
    await api().post(`${API}/newsletter/confirm`).send({ token }).expect(200);
    await api().post(`${API}/newsletter/confirm`).send({ token }).expect(410);
    expect(await consent.canSend('EMAIL', raw)).toBe(true);

    // Signing up again while subscribed sends nothing new.
    await api()
      .post(`${API}/newsletter/subscribe`)
      .send({ email: address })
      .expect(200);
    expect(await mails(address)).toBe(1);

    const csv = await api()
      .get(`${API}/admin/newsletter/export`)
      .set(bearer(owner))
      .expect(200);
    expect(csv.text.startsWith('\uFEFF')).toBe(true);
    expect(csv.text).toContain(address);

    const link = new URL(consent.unsubscribeLink(address, 'en'));
    expect(link.pathname).toBe('/en/newsletter/unsubscribe');
    await api()
      .post(`${API}/newsletter/unsubscribe`)
      .send({ email: address, token: 'x'.repeat(22) })
      .expect(400);
    const unsub = {
      email: link.searchParams.get('e'),
      token: link.searchParams.get('t'),
    };
    await api().post(`${API}/newsletter/unsubscribe`).send(unsub).expect(200);
    await api().post(`${API}/newsletter/unsubscribe`).send(unsub).expect(200);
    expect(await consent.canSend('EMAIL', address)).toBe(false);
    expect((await rows(address)).map((r) => [r.status, r.source])).toEqual([
      ['GRANTED', 'NEWSLETTER_FORM'],
      ['WITHDRAWN', 'UNSUBSCRIBE_LINK'],
    ]);
    expect(
      (
        await api()
          .get(`${API}/admin/newsletter/export`)
          .set(bearer(owner))
          .expect(200)
      ).text,
    ).not.toContain(address);
    expect(await consent.filterSendable('EMAIL', [address])).toEqual([]);

    // Coming back takes a fresh confirmation.
    await api()
      .post(`${API}/newsletter/subscribe`)
      .send({ email: address })
      .expect(200);
    expect(await mails(address)).toBe(2);
    await api()
      .post(`${API}/newsletter/confirm`)
      .send({ token: await confirmToken(address) })
      .expect(200);
    expect(
      await consent.filterSendable('EMAIL', [raw, 'nobody@x.com']),
    ).toEqual([address]);

    // Consent is evidence: never edited or removed.
    await expect(
      prisma.marketingConsent.deleteMany({ where: { subject: address } }),
    ).rejects.toThrow(/append-only/);
  });

  it('refuses expired links and drops bot sign-ups', async () => {
    const address = email().toLowerCase();
    await api()
      .post(`${API}/newsletter/subscribe`)
      .send({ email: address })
      .expect(200);
    const token = await confirmToken(address);
    await prisma.newsletterSubscriber.update({
      where: { email: address },
      data: { tokenExpiresAt: new Date(Date.now() - 1000) },
    });
    await api().post(`${API}/newsletter/confirm`).send({ token }).expect(410);

    const bot = email().toLowerCase();
    await api()
      .post(`${API}/newsletter/subscribe`)
      .send({ email: bot, website: 'http://spam.example' })
      .expect(200);
    expect(
      await prisma.newsletterSubscriber.count({ where: { email: bot } }),
    ).toBe(0);
    await api()
      .post(`${API}/newsletter/subscribe`)
      .send({ email: 'not-an-email' })
      .expect(400);
  });

  it('lets a customer opt in from the account only for a verified address', async () => {
    const reg = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Nadia Karim',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    );
    const t = reg.accessToken as string;
    const me = data(
      await api().get(`${API}/users/me`).set(bearer(t)).expect(200),
    );
    const prefs = data(
      await api().get(`${API}/users/me/marketing`).set(bearer(t)).expect(200),
    );
    expect(prefs).toMatchObject({
      email: null,
      sms: { verified: false, granted: false },
    });
    await api()
      .put(`${API}/users/me/marketing`)
      .set(bearer(t))
      .send({ sms: true })
      .expect(409);
    await api()
      .put(`${API}/users/me/marketing`)
      .set(bearer(t))
      .send({ email: true })
      .expect(409);

    await prisma.user.update({
      where: { id: me.id },
      data: { phoneVerifiedAt: new Date() },
    });
    expect(
      data(
        await api()
          .put(`${API}/users/me/marketing`)
          .set(bearer(t))
          .send({ sms: true })
          .expect(200),
      ).sms.granted,
    ).toBe(true);
    expect(await consent.canSend('SMS', me.phone)).toBe(true);
    await api()
      .put(`${API}/users/me/marketing`)
      .set(bearer(t))
      .send({ sms: false })
      .expect(200);
    expect(await consent.canSend('SMS', me.phone)).toBe(false);

    await api().get(`${API}/admin/newsletter`).set(bearer(t)).expect(403);
    const list = await api()
      .get(`${API}/admin/newsletter`)
      .set(bearer(owner))
      .expect(200);
    expect(data(list).counts.CONFIRMED).toBeGreaterThan(0);
  });
});
