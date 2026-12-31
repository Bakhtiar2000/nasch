import { HttpException } from '@nestjs/common';
import type { IntegrationService } from 'src/main/integration/integration.service';
import { BotCheckService } from './bot-check.service';

const service = (enabled: boolean) =>
  new BotCheckService({
    resolve: jest
      .fn()
      .mockResolvedValue(
        enabled
          ? { enabled: true, values: { siteKey: 'site', secretKey: 'secret' } }
          : { enabled: false, values: null },
      ),
  } as unknown as IntegrationService);

const answer = (status: number, body: unknown) =>
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('BotCheckService (D-93)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does nothing while Turnstile is not connected', async () => {
    const fetch = jest.spyOn(global, 'fetch');
    await expect(service(false).assert(undefined)).resolves.toBeUndefined();
    await expect(service(false).siteKey()).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('verifies the token server to server and passes a good one', async () => {
    const fetch = answer(200, { success: true });
    await expect(service(true).assert('tok')).resolves.toBeUndefined();
    const [url, init] = fetch.mock.calls[0];
    expect(url).toContain('challenges.cloudflare.com');
    const body = init?.body as URLSearchParams;
    expect(body.get('secret')).toBe('secret');
    expect(body.get('response')).toBe('tok');
    await expect(service(true).siteKey()).resolves.toBe('site');
  });

  it('refuses a missing or rejected token with 403', async () => {
    const fetch = answer(200, {
      success: false,
      'error-codes': ['invalid-input-response'],
    });
    await expect(service(true).assert('bad')).rejects.toMatchObject({
      status: 403,
    });
    const err = await service(true)
      .assert(undefined)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect(fetch).toHaveBeenCalledTimes(1); // no token, no network call
  });

  it('lets the request through when Cloudflare is down', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNRESET'));
    await expect(service(true).assert('tok')).resolves.toBeUndefined();
    answer(503, {});
    await expect(service(true).assert('tok')).resolves.toBeUndefined();
  });
});
