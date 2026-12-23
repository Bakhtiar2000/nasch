import { NotFoundException, type ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { MetricsTokenGuard } from './metrics-token.guard';

const TOKEN = 'x'.repeat(40);
const guard = (token?: string) =>
  new MetricsTokenGuard({ get: () => token } as unknown as ConfigService);
const ctx = (authorization?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        header: (n: string) =>
          n === 'authorization' ? authorization : undefined,
      }),
    }),
  }) as unknown as ExecutionContext;

describe('MetricsTokenGuard', () => {
  it('hides the route when no token is configured', () => {
    expect(() => guard(undefined).canActivate(ctx(`Bearer ${TOKEN}`))).toThrow(
      NotFoundException,
    );
    expect(() => guard('  ').canActivate(ctx('Bearer   '))).toThrow(
      NotFoundException,
    );
  });

  it('answers a wrong or missing token with the same 404', () => {
    expect(() => guard(TOKEN).canActivate(ctx())).toThrow(NotFoundException);
    expect(() => guard(TOKEN).canActivate(ctx(`Bearer ${TOKEN}y`))).toThrow(
      NotFoundException,
    );
    expect(() => guard(TOKEN).canActivate(ctx(TOKEN))).toThrow(
      NotFoundException,
    );
  });

  it('lets the monitoring system in', () => {
    expect(guard(TOKEN).canActivate(ctx(`Bearer ${TOKEN}`))).toBe(true);
  });
});
