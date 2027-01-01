import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request } from 'express';
import { isConsoleUser, isOwner } from 'src/main/team/access';
import { type Permission, permissionLabel } from 'src/main/team/permissions';

type Mode = 'all' | 'any' | 'owner' | 'console';

/**
 * Refuses a console route to anyone whose permissions do not cover it (D-06).
 *
 * Reads `request.user.permissions`, which only `AuthGuard` sets — from the
 * database row, on every request. So this is always paired with it, after it:
 * `@UseGuards(AuthGuard, Can('orders.manage'))`. On its own it refuses
 * everyone, because there is no user to read.
 *
 * 403, never 401: the browser treats a 401 as an expired session and signs
 * the user out (F-11).
 */
export class PermissionGuard implements CanActivate {
  constructor(
    readonly mode: Mode,
    readonly required: readonly Permission[],
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    if (!user) {
      throw new HttpException('User not found', HttpStatus.UNAUTHORIZED);
    }
    // Before the owner's pass: "the team must use two-factor" covers the
    // owner's account too, the one most worth taking over. Turning it on is an
    // account route (AuthGuard only), so this never locks anyone out of that.
    if (user.mustEnrolTwoFactor) {
      throw new HttpException(
        {
          message:
            'Turn on two-factor sign-in before using the console: the team must use it. Open Two-factor sign-in in the console menu.',
          errorDetails: { code: 'TWO_FACTOR_REQUIRED' },
        },
        HttpStatus.FORBIDDEN,
      );
    }
    if (isOwner(user.role)) return true;

    if (this.mode === 'console') {
      if (isConsoleUser(user.role)) return true;
      throw new HttpException(
        "You don't have access to the console.",
        HttpStatus.FORBIDDEN,
      );
    }

    if (this.mode === 'owner') {
      throw new HttpException(
        'Only the owner can do this.',
        HttpStatus.FORBIDDEN,
      );
    }

    const held = new Set(user.permissions ?? []);
    const allowed =
      this.mode === 'all'
        ? this.required.every((p) => held.has(p))
        : this.required.some((p) => held.has(p));
    if (allowed) return true;

    const missing = this.required.filter((p) => !held.has(p));
    const names = missing.map((p) => `“${permissionLabel(p)}”`);
    const wanted =
      this.mode === 'any' ? names.join(' or ') : names.join(' and ');
    throw new HttpException(
      `You don't have permission to do this. It needs ${wanted}; ask the owner or whoever manages your team.`,
      HttpStatus.FORBIDDEN,
    );
  }
}

/** Every one of these permissions. */
export const Can = (...permissions: [Permission, ...Permission[]]) =>
  new PermissionGuard('all', permissions);

/** At least one of these permissions — for a route two areas both need. */
export const CanAny = (
  ...permissions: [Permission, Permission, ...Permission[]]
) => new PermissionGuard('any', permissions);

/**
 * The owner alone: credentials (D-25, D-49), ownership. Not a permission,
 * so no role can ever carry it.
 */
export const OwnerOnly = () => new PermissionGuard('owner', []);

/**
 * Anyone who works in the console (the owner or a team member), whatever
 * their role, still behind the two-factor rule. For routes that answer each
 * caller only from their own permissions, such as the console summary.
 */
export const ConsoleOnly = () => new PermissionGuard('console', []);
