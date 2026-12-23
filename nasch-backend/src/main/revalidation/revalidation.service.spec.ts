import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { RevalidationService } from './revalidation.service';

const URL_ = 'http://web:3000/api/revalidate';
const SECRET = 'r'.repeat(40);

function service(env: Record<string, string | undefined>) {
  return new RevalidationService(
    new ConfigService(env as Record<string, unknown>),
  );
}

describe('RevalidationService', () => {
  let fetchMock: jest.SpyInstance;
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('does nothing unless both the URL and the secret are set', async () => {
    const s = service({ REVALIDATE_URL: URL_ });
    expect(s.enabled).toBe(false);
    s.revalidate(['catalogue']);
    await jest.runAllTimersAsync();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the tags of changes close together as one request, with the secret', async () => {
    const s = service({ REVALIDATE_URL: URL_, REVALIDATE_SECRET: SECRET });
    s.revalidate(['catalogue']);
    s.revalidate(['reviews', 'catalogue']);
    expect(fetchMock).not.toHaveBeenCalled();
    await jest.runAllTimersAsync();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(URL_);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).authorization).toBe(
      `Bearer ${SECRET}`,
    );
    expect(JSON.parse(init.body as string)).toEqual({
      tags: ['catalogue', 'reviews'],
    });
  });

  it('logs a failure without the URL and never throws', async () => {
    fetchMock.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    const s = service({ REVALIDATE_URL: URL_, REVALIDATE_SECRET: SECRET });
    s.revalidate(['content']);
    await expect(s.flush()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(line).toContain('content');
    expect(line).not.toContain('web:3000');
  });

  it('treats a refusal from the storefront as a failure', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    const s = service({ REVALIDATE_URL: URL_, REVALIDATE_SECRET: SECRET });
    s.revalidate(['settings']);
    await s.flush();
    expect(String(warn.mock.calls[0][0])).toContain('401');
  });
});
