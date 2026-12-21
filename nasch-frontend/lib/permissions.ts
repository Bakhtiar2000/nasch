/** What the API says a signed-in account is. Permissions come from the server. */
export interface SessionUser {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: "CUSTOMER" | "STAFF" | "OWNER";
  locale: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  permissions: string[];
}

/** UI hint only — every route is enforced again by the backend. */
export const can = (user: SessionUser | null, permission: string): boolean =>
  !!user && (user.role === "OWNER" || user.permissions.includes(permission));

export const isStaff = (user: SessionUser | null): boolean =>
  !!user && (user.role === "OWNER" || user.role === "STAFF");
