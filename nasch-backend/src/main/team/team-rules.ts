import { HttpException, HttpStatus } from '@nestjs/common';
import { UserRole } from 'src/generated/prisma';
import { isOwner, isTeamMember, permissionsOf } from './access';
import {
  beyondHolder,
  missingPrerequisites,
  permissionLabel,
  type Permission,
} from './permissions';

/**
 * Who may change whom, and what (D-06). Pure, so every rule is pinned by a
 * test without a database.
 *
 * The rules are the industry's, chiefly Saleor's and BigCommerce's:
 *
 * - **The owner is untouchable** from the team pages: not edited, not
 *   deactivated, never given a role. Ownership moves only by transfer.
 * - **Nobody changes their own access** — their role, their status — so a
 *   manager cannot lock themselves out or widen their own reach.
 * - **No escalation.** A team manager may grant only permissions they hold,
 *   and may not touch a member, or a role, that holds more than they do:
 *   otherwise "manage team" quietly becomes "everything".
 */

export interface Actor {
  id: string;
  role: string;
  permissions: readonly Permission[];
}

export interface MemberTarget {
  id: string;
  role: string;
  /** The member's current role's saved keys. */
  rolePermissions: readonly unknown[] | null | undefined;
}

const forbid = (message: string) =>
  new HttpException(message, HttpStatus.FORBIDDEN);

const list = (keys: readonly Permission[]) =>
  keys.map((k) => `“${permissionLabel(k)}”`).join(', ');

/** Refuses a set that goes beyond what the actor holds. */
export function assertWithinActor(
  actor: Actor,
  wanted: readonly Permission[],
  what: string,
) {
  if (isOwner(actor.role)) return;
  const beyond = beyondHolder(actor.permissions, wanted);
  if (beyond.length) {
    throw forbid(
      `You can't ${what}: it includes ${list(beyond)}, which you don't have yourself. Only someone who holds a permission can hand it out.`,
    );
  }
}

/** May the actor edit, re-role or deactivate this member at all? */
export function assertCanManageMember(actor: Actor, target: MemberTarget) {
  if (target.id === actor.id) {
    throw forbid(
      "You can't change your own role or status. Ask the owner or another team manager.",
    );
  }
  if (isOwner(target.role)) {
    throw forbid(
      "The owner's access can't be changed. Ownership moves only by a transfer, which the owner makes.",
    );
  }
  if (!isTeamMember(target.role)) {
    throw new HttpException(
      'That account is not a team member.',
      HttpStatus.NOT_FOUND,
    );
  }
  assertWithinActor(
    actor,
    permissionsOf(target.role, target.rolePermissions),
    'change this team member, who can do things you cannot',
  );
}

/** May the actor give this role to someone? */
export function assertCanAssignRole(
  actor: Actor,
  rolePermissions: readonly unknown[],
) {
  assertWithinActor(
    actor,
    permissionsOf(UserRole.STAFF, rolePermissions),
    'give this role',
  );
}

/**
 * May the actor change this role's permissions to `next`? Not the role they
 * hold themselves — every holder would change with them, the actor included —
 * and neither its current nor its new set may go beyond the actor's.
 */
export function assertCanEditRole(
  actor: Actor & { teamRoleId: string | null },
  role: { id: string; permissions: readonly unknown[] },
  next: readonly Permission[] | null,
) {
  if (!isOwner(actor.role) && actor.teamRoleId === role.id) {
    throw forbid(
      "You can't edit or delete the role you hold yourself. Ask the owner or another team manager.",
    );
  }
  assertWithinActor(
    actor,
    permissionsOf(UserRole.STAFF, role.permissions),
    'change this role, which can do things you cannot',
  );
  if (next) assertWithinActor(actor, next, 'save this role');
}

/** A role must not grant a permission whose page it cannot load. */
export function assertPrerequisites(set: readonly Permission[]) {
  const missing = missingPrerequisites(set);
  if (!missing.length) return;
  const [first] = missing;
  throw new HttpException(
    `${permissionLabel(first.key)} needs ${list(first.needs)} as well — add it, or remove ${permissionLabel(first.key)}.`,
    HttpStatus.BAD_REQUEST,
  );
}
