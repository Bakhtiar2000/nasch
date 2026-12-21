import type { Permission } from 'src/main/team/permissions';
import { permissionsOf } from 'src/main/team/access';

type UserRow = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: string;
  locale: string;
  isGuest: boolean;
  status: string;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  totpEnabledAt: Date | null;
  teamRoleId: string | null;
  teamRole?: { permissions: string[] } | null;
};

export interface PublicUser {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: string;
  locale: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  permissions: Permission[];
}

/**
 * What the API says about an account. A guest's synthetic address is never
 * returned (D-20); no hash or secret ever is.
 */
export function publicUser(user: UserRow): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    phone: user.phone,
    email:
      user.email && !user.email.endsWith('@guest.local') ? user.email : null,
    role: user.role,
    locale: user.locale,
    emailVerified: user.emailVerifiedAt !== null,
    phoneVerified: user.phoneVerifiedAt !== null,
    twoFactorEnabled: user.totpEnabledAt !== null,
    permissions: permissionsOf(user.role, user.teamRole?.permissions),
  };
}
