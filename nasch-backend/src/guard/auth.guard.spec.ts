import { HttpException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { issuedBeforeRevocation } from './auth.guard';
import { Can, ConsoleOnly } from './permission.guard';

describe('issuedBeforeRevocation', () => {
  const at = new Date('2026-12-29T06:00:10.700Z'); // mid-second on purpose

  it('passes everything when sessions were never revoked', () => {
    expect(issuedBeforeRevocation(1, null)).toBe(false);
  });

  it('refuses a token from an earlier second than the revocation', () => {
    const second = Math.floor(at.getTime() / 1000);
    expect(issuedBeforeRevocation(second - 1, at)).toBe(true);
    expect(issuedBeforeRevocation(undefined, at)).toBe(true);
  });

  it('keeps a token from the same second or later (the kept session refreshing)', () => {
    const second = Math.floor(at.getTime() / 1000);
    expect(issuedBeforeRevocation(second, at)).toBe(false);
    expect(issuedBeforeRevocation(second + 5, at)).toBe(false);
  });
});

describe('PermissionGuard and the two-factor requirement', () => {
  const context = (user: object) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  it('refuses even the owner until two-factor is on, with a code the console can read', () => {
    const guard = Can('orders.view');
    try {
      guard.canActivate(context({ role: 'OWNER', mustEnrolTwoFactor: true }));
      throw new Error('should have refused');
    } catch (e) {
      expect(e).toBeInstanceOf(HttpException);
      expect((e as HttpException).getStatus()).toBe(403);
      expect((e as HttpException).getResponse()).toMatchObject({
        errorDetails: { code: 'TWO_FACTOR_REQUIRED' },
      });
    }
    expect(guard.canActivate(context({ role: 'OWNER' }))).toBe(true);
  });

  it('ConsoleOnly lets the owner and the team in, never a customer, and still asks for two-factor', () => {
    const guard = ConsoleOnly();
    expect(guard.canActivate(context({ role: 'OWNER' }))).toBe(true);
    expect(guard.canActivate(context({ role: 'STAFF', permissions: [] }))).toBe(
      true,
    );
    expect(() => guard.canActivate(context({ role: 'CUSTOMER' }))).toThrow(
      HttpException,
    );
    expect(() =>
      guard.canActivate(context({ role: 'STAFF', mustEnrolTwoFactor: true })),
    ).toThrow(HttpException);
  });
});
