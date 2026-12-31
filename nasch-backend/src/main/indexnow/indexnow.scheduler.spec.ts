import { ConfigService } from '@nestjs/config';
import { IndexNowRepository } from './indexnow.repository';
import { IndexNowScheduler } from './indexnow.scheduler';
import { IndexNowService } from './indexnow.service';

const config = (env: Record<string, string>) =>
  ({ get: (k: string) => env[k] }) as unknown as ConfigService;

const deployed = {
  NODE_ENV: 'production',
  INDEXNOW_KEY: 'a1b2c3d4e5f6',
  FRONTEND_URL: 'https://nasch.example',
};

describe('IndexNow service and scheduler (D-85)', () => {
  const changed = {
    products: ['velvet'],
    collections: [],
    pages: [{ kind: 'POST' as const, slug: 'news' }],
  };
  let repo: { changedSince: jest.Mock };
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    repo = { changedSince: jest.fn().mockResolvedValue(changed) };
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 202 }));
  });
  afterEach(() => fetchMock.mockRestore());

  const service = (env: Record<string, string>) =>
    new IndexNowService(repo as unknown as IndexNowRepository, config(env));

  it('is off locally, without a key, or with a malformed key', () => {
    expect(service({ ...deployed, NODE_ENV: 'development' }).enabled).toBe(
      false,
    );
    expect(service({ ...deployed, INDEXNOW_KEY: '' }).enabled).toBe(false);
    expect(service({ ...deployed, INDEXNOW_KEY: 'bad key' }).enabled).toBe(
      false,
    );
    expect(service(deployed).enabled).toBe(true);
  });

  it('sends the changed addresses with the key and its location', async () => {
    const n = await service(deployed).submitChanges(new Date(0), new Date());
    expect(n).toBe(4);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.indexnow.org/indexnow');
    expect(JSON.parse(init.body as string)).toEqual({
      host: 'nasch.example',
      key: 'a1b2c3d4e5f6',
      keyLocation: 'https://nasch.example/indexnow-key.txt',
      urlList: [
        'https://nasch.example/product/velvet',
        'https://nasch.example/blog/news',
        'https://nasch.example/shop',
        'https://nasch.example/blog',
      ],
    });
  });

  it('sends nothing when nothing changed, and nothing at all when off', async () => {
    repo.changedSince.mockResolvedValue({
      products: [],
      collections: [],
      pages: [],
    });
    expect(await service(deployed).submitChanges(new Date(0), new Date())).toBe(
      0,
    );
    expect(
      await service({ ...deployed, NODE_ENV: 'test' }).submitChanges(
        new Date(0),
        new Date(),
      ),
    ).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the window after a refusal, and moves it on after a success', async () => {
    const scheduler = new IndexNowScheduler(
      service(deployed),
      config(deployed),
    );
    const t0 = new Date('2026-12-29T10:00:00Z');
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect(await scheduler.tick(t0)).toBe(0); // never throws
    const t1 = new Date('2026-12-29T10:10:00Z');
    expect(await scheduler.tick(t1)).toBe(4);
    const t2 = new Date('2026-12-29T10:20:00Z');
    await scheduler.tick(t2);
    const sinces = repo.changedSince.mock.calls.map((c) =>
      (c[0] as Date).toISOString(),
    );
    // First two look back 15 min (+1 min overlap) from their own time: the failure kept no mark.
    expect(sinces[0]).toBe('2026-12-29T09:44:00.000Z');
    expect(sinces[1]).toBe('2026-12-29T09:54:00.000Z');
    // After a success, from that success minus the overlap.
    expect(sinces[2]).toBe('2026-12-29T10:09:00.000Z');
  });
});
