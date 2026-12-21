import { UserRole } from 'src/generated/prisma';
import {
  normalisePermissions,
  PERMISSIONS,
  type Permission,
} from './permissions';

/** The owner: every permission, never restricted, sole holder of credentials. */
export const isOwner = (role: string | undefined) => role === UserRole.OWNER;

/** A team member's access is exactly their team role. */
export const isTeamMember = (role: string | undefined) =>
  role === UserRole.STAFF;

/** The console: the owner and the team. Customers never. */
export const isConsoleUser = (role: string | undefined) =>
  isOwner(role) || isTeamMember(role);

/**
 * What an account may do. The owner holds every permission; a team member
 * exactly their role's, filtered to keys `permissions.ts` still names; a
 * customer — or a team member with no role — nothing.
 */
export function permissionsOf(
  role: string,
  saved: readonly unknown[] | null | undefined,
): Permission[] {
  if (isOwner(role)) return [...PERMISSIONS];
  if (!isTeamMember(role)) return [];
  return normalisePermissions(saved ?? []);
}

/** Cost price is visible and editable only with `products.costs` (the owner has it). */
export const canSeeCosts = (
  user: { permissions?: readonly string[] } | undefined,
): boolean => !!user?.permissions?.includes('products.costs');
