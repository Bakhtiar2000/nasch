import { UserRole } from 'src/generated/prisma';
import type { Permission } from 'src/main/team/permissions';

export type TUser = {
  id: string;
  email: string | null;
  role: UserRole;
  iat: number;
  /**
   * What this account may do in the console (D-06), read by `AuthGuard` from
   * the database on every request — never from the token, so a role edited or
   * taken away applies to the next request. Every permission for the owner; the
   * team role's for a team member; none for a customer.
   */
  permissions?: readonly Permission[];
  teamRoleId?: string | null;
  /**
   * The team must use two-factor sign-in (`auth.requireStaffTwoFactor`) and
   * this console account has not turned it on: every console route refuses
   * until it does. Its own account routes (turning 2FA on) still work.
   */
  mustEnrolTwoFactor?: boolean;
};
