import { PermissionGuard } from 'src/guard/permission.guard';
import { AuthGuard } from 'src/guard/auth.guard';

type Guards = unknown[];

const guardsOf = (target: object | undefined): Guards =>
  ((target && Reflect.getMetadata('__guards__', target)) ?? []) as Guards;

/**
 * Every guard a route runs: the controller's, then the handler's — the order
 * Nest runs them in. Read from the metadata `@UseGuards` writes.
 */
export function routeGuards(
  controller: abstract new (...args: never[]) => unknown,
  handler: string,
): Guards {
  const method = Object.getOwnPropertyDescriptor(controller.prototype, handler)
    ?.value as object | undefined;
  if (!method) throw new Error(`${controller.name} has no ${handler}`);
  return [...guardsOf(controller), ...guardsOf(method)];
}

/**
 * What a route asks of a console user (D-50): the permissions its
 * `Can`/`CanAny` guards name, `'owner'` for `OwnerOnly`, nothing for a route
 * no permission guard covers.
 */
export function permissionsOn(
  controller: abstract new (...args: never[]) => unknown,
  handler: string,
): string[] {
  return routeGuards(controller, handler)
    .filter((g): g is PermissionGuard => g instanceof PermissionGuard)
    .flatMap((g) => (g.mode === 'owner' ? ['owner'] : [...g.required]));
}

/** Whether `AuthGuard` runs before the route's first permission guard. */
export function authBeforePermissions(
  controller: abstract new (...args: never[]) => unknown,
  handler: string,
): boolean {
  const guards = routeGuards(controller, handler);
  const firstPermission = guards.findIndex((g) => g instanceof PermissionGuard);
  if (firstPermission < 0) return true;
  return guards.slice(0, firstPermission).some((g) => g === AuthGuard);
}
