import { Controller, Delete, Get, Post } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { Revalidates } from './revalidation';
import { RevalidationInterceptor } from './revalidation.interceptor';
import type { RevalidationService } from './revalidation.service';

@Revalidates('catalogue')
@Controller()
class Fixture {
  @Get() read() {}
  @Post() create() {}
  @Revalidates('reviews')
  @Delete()
  remove() {}
}
class Untagged {
  @Post() create() {}
}

function run(
  cls: object,
  handler: string,
  method: string,
  opts: { status?: number; fail?: boolean } = {},
) {
  const revalidate = jest.fn();
  const interceptor = new RevalidationInterceptor(new Reflector(), {
    revalidate,
  } as unknown as RevalidationService);
  const context = {
    getType: () => 'http',
    getClass: () => cls,
    getHandler: () =>
      (cls as { prototype: Record<string, unknown> }).prototype[handler],
    switchToHttp: () => ({
      getRequest: () => ({ method }),
      getResponse: () => ({ statusCode: opts.status ?? 200 }),
    }),
  } as unknown as ExecutionContext;
  const next: CallHandler = {
    handle: () =>
      opts.fail ? throwError(() => new Error('no')) : of(undefined),
  };
  return {
    revalidate,
    done: lastValueFrom(interceptor.intercept(context, next)),
  };
}

describe('RevalidationInterceptor', () => {
  it('refreshes the class tags after a change that succeeded', async () => {
    const { revalidate, done } = run(Fixture, 'create', 'POST');
    await done;
    expect(revalidate).toHaveBeenCalledWith(['catalogue']);
  });

  it('merges route and class tags', async () => {
    const { revalidate, done } = run(Fixture, 'remove', 'DELETE');
    await done;
    expect(revalidate.mock.calls[0][0].sort()).toEqual([
      'catalogue',
      'reviews',
    ]);
  });

  it('never for a read, a failed change, an error status or an untagged route', async () => {
    const read = run(Fixture, 'read', 'GET');
    await read.done;
    const failed = run(Fixture, 'create', 'POST', { fail: true });
    await expect(failed.done).rejects.toThrow('no');
    const refused = run(Fixture, 'create', 'POST', { status: 409 });
    await refused.done;
    const untagged = run(Untagged, 'create', 'POST');
    await untagged.done;
    for (const r of [read, failed, refused, untagged])
      expect(r.revalidate).not.toHaveBeenCalled();
  });
});
