import { Logger } from '@nestjs/common';
import {
  ResilientThrottlerStorage,
  throttlerOptions,
} from './throttler-storage';
import { DEFAULT_THROTTLE } from './throttle';

const RECORD = {
  totalHits: 3,
  timeToExpire: 60,
  isBlocked: false,
  timeToBlockExpire: 0,
};

function sharedStorage(increment: jest.Mock) {
  return { increment, onModuleDestroy: jest.fn() };
}

describe('throttler storage', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  it('counts in memory when REDIS_URL is unset — one instance needs nothing', () => {
    expect(throttlerOptions(undefined)).toEqual({
      throttlers: [DEFAULT_THROTTLE],
    });
    expect(throttlerOptions('  ')).toEqual({ throttlers: [DEFAULT_THROTTLE] });
  });

  it('uses the shared store when REDIS_URL is set', () => {
    const options = throttlerOptions('redis://127.0.0.1:1');
    expect(options).toMatchObject({ throttlers: [DEFAULT_THROTTLE] });
    const storage = options.storage as ResilientThrottlerStorage;
    expect(storage).toBeInstanceOf(ResilientThrottlerStorage);
    storage.onModuleDestroy();
  });

  it('answers from the shared store while it is up', async () => {
    const shared = sharedStorage(jest.fn().mockResolvedValue(RECORD));
    const storage = new ResilientThrottlerStorage(shared);

    await expect(
      storage.increment('k', 60_000, 10, 0, 'default'),
    ).resolves.toBe(RECORD);
    expect(shared.increment).toHaveBeenCalledWith(
      'k',
      60_000,
      10,
      0,
      'default',
    );
    storage.onModuleDestroy();
  });

  it('falls back to memory when Redis fails, so an outage is not a 500', async () => {
    const shared = sharedStorage(
      jest.fn().mockRejectedValue(new Error("Stream isn't writeable")),
    );
    const storage = new ResilientThrottlerStorage(shared);

    const first = await storage.increment('k', 60_000, 2, 60_000, 'default');
    const second = await storage.increment('k', 60_000, 2, 60_000, 'default');
    const third = await storage.increment('k', 60_000, 2, 60_000, 'default');

    // Memory still counts, so the limit still holds on this instance.
    expect([first.totalHits, second.totalHits, third.totalHits]).toEqual([
      1, 2, 3,
    ]);
    expect(third.isBlocked).toBe(true);
    // Logged once for the outage, not once per request.
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/Redis is unreachable/),
    );
    storage.onModuleDestroy();
  });

  it('closes the shared connection on shutdown', () => {
    const shared = sharedStorage(jest.fn());
    new ResilientThrottlerStorage(shared).onModuleDestroy();
    expect(shared.onModuleDestroy).toHaveBeenCalled();
  });
});
