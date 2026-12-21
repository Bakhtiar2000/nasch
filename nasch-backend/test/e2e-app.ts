import { Injectable } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { SmsService } from '../src/lib/sms.service';

export const OWNER = {
  identifier: 'owner@e2e.nasch.local',
  password: 'E2e-Owner-Pass-1!',
};

/** Captures every SMS instead of logging it, so a test can read the OTP. */
@Injectable()
export class CapturingSms {
  readonly sent: { phone: string; text: string }[] = [];
  readonly configured = false;
  send(phone: string, text: string) {
    this.sent.push({ phone, text });
    return Promise.resolve();
  }
  lastCode(phone: string): string {
    const m = [...this.sent].reverse().find((s) => s.phone === phone);
    const code = m?.text.match(/\b(\d{6})\b/)?.[1];
    if (!code) throw new Error(`no SMS code sent to ${phone}`);
    return code;
  }
}

export interface E2eContext {
  app: NestExpressApplication;
  sms: CapturingSms;
  http: () => ReturnType<typeof request>;
}

/** The real application, configured exactly as `main.ts` configures it. */
export async function createE2eApp(): Promise<E2eContext> {
  const sms = new CapturingSms();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SmsService)
    .useValue(sms)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: ['error'],
  });
  configureApp(app);
  await app.init();
  return { app, sms, http: () => request(app.getHttpServer()) };
}

export type Envelope<T = any> = {
  statusCode: number;
  success: boolean;
  message: string;
  meta?: any;
  data: T;
};

export const API = '/api/v1';

export async function signIn(
  ctx: E2eContext,
  identifier: string,
  password: string,
  extra: object = {},
) {
  const res = await ctx
    .http()
    .post(`${API}/auth/login`)
    .send({ identifier, password, ...extra });
  return res;
}

export async function ownerToken(ctx: E2eContext): Promise<string> {
  const res = await signIn(ctx, OWNER.identifier, OWNER.password);
  if (res.status !== 200)
    throw new Error(
      `owner sign-in failed: ${res.status} ${JSON.stringify(res.body)} — run npm run e2e:prepare`,
    );
  return (res.body as Envelope).data.accessToken;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export function cookieOf(
  res: { headers: Record<string, any> },
  name = 'nasch_rt',
): string {
  const raw = res.headers['set-cookie'] as string[] | string | undefined;
  const cookies = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const c = cookies.find((x) => x.startsWith(`${name}=`));
  if (!c) throw new Error(`no ${name} cookie`);
  return c.split(';')[0];
}

let counter = Date.now() % 100_000_000;
/** A fresh valid Bangladesh mobile number per call. */
export function freshPhone(): string {
  counter += 1;
  return `017${String(counter).padStart(8, '0').slice(-8)}`;
}
export const freshEmail = () =>
  `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.nasch.local`;

/** The newest Mailpit message to an address, as text. */
export async function mailTo(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const search = await fetch(
      `http://localhost:8026/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    );
    const list = (await search.json()) as { messages?: { ID: string }[] };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (
        await fetch(`http://localhost:8026/api/v1/message/${id}`)
      ).json()) as { Text: string };
      return msg.Text;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`no mail arrived for ${email} (is Mailpit up on :8026?)`);
}
