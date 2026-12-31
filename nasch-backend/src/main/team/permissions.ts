/**
 * What a team member may do (D-06).
 *
 * The **only** list of permissions. A role is a named set of these keys
 * (`team_roles.permissions`); a route names the key it needs with
 * `Can(...)` (`src/guard/permission.guard.ts`). Admins choose from this list —
 * they never invent a key, and a saved key this file no longer names is
 * dropped when the role is read, so retiring a permission cannot leave a stale
 * grant behind.
 *
 * The **owner** is never restricted. Credentials, ownership transfer and
 * billing are the owner's alone and are deliberately *not* permissions.
 */
export const PERMISSIONS = [
  'orders.view',
  'orders.manage',
  'orders.cancel',
  'orders.override',
  'payments.view',
  'payments.refund',
  'returns.manage',
  'products.view',
  'products.manage',
  'products.costs',
  'inventory.view',
  'inventory.adjust',
  'inventory.manage',
  'customers.view',
  'customers.manage',
  'customers.export',
  'reviews.moderate',
  'crm.manage',
  'marketing.manage',
  'shipping.manage',
  'content.manage',
  'reports.view',
  'notifications.manage',
  'settings.manage',
  'audit.view',
  'staff.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type PermissionGroup =
  | 'Orders & payments'
  | 'Catalogue & inventory'
  | 'Customers & CRM'
  | 'Marketing & content'
  | 'Reports'
  | 'System';

export interface PermissionInfo {
  key: Permission;
  group: PermissionGroup;
  label: string;
  description: string;
  /** Money leaves the shop, or access to the console itself changes. */
  sensitive?: boolean;
  /** Granting this is pointless without these; checked when a role is saved. */
  requires?: Permission[];
}

export const PERMISSION_CATALOGUE: readonly PermissionInfo[] = [
  {
    key: 'orders.view',
    group: 'Orders & payments',
    label: 'View orders',
    description: 'See orders, items, timelines and delivery details.',
  },
  {
    key: 'orders.manage',
    group: 'Orders & payments',
    label: 'Process orders',
    description:
      'Confirm orders and move them through preparation and shipping.',
    requires: ['orders.view'],
  },
  {
    key: 'orders.cancel',
    group: 'Orders & payments',
    label: 'Cancel orders',
    description: 'Cancel or reject orders (restocks and releases coupons).',
    requires: ['orders.view'],
  },
  {
    key: 'orders.override',
    group: 'Orders & payments',
    label: 'Override order rules',
    description:
      'Mark an order delivered or ready outside the normal flow, with a recorded reason.',
    sensitive: true,
    requires: ['orders.manage'],
  },
  {
    key: 'payments.view',
    group: 'Orders & payments',
    label: 'View payments',
    description: 'See payments, transactions and reconciliation.',
    requires: ['orders.view'],
  },
  {
    key: 'payments.refund',
    group: 'Orders & payments',
    label: 'Refunds and cash records',
    description:
      'Issue refunds and record cash payments. Money leaves the shop.',
    sensitive: true,
    requires: ['payments.view'],
  },
  {
    key: 'returns.manage',
    group: 'Orders & payments',
    label: 'Manage returns',
    description: 'Approve, receive and inspect returns.',
    requires: ['orders.view'],
  },
  {
    key: 'products.view',
    group: 'Catalogue & inventory',
    label: 'View catalogue',
    description: 'See products (including drafts), categories and collections.',
  },
  {
    key: 'products.manage',
    group: 'Catalogue & inventory',
    label: 'Manage catalogue',
    description:
      'Create, edit and archive products, variants, categories, collections and media.',
    requires: ['products.view'],
  },
  {
    key: 'products.costs',
    group: 'Catalogue & inventory',
    label: 'See cost prices',
    description: 'See and change what the shop paid for each variant.',
    sensitive: true,
    requires: ['products.manage'],
  },
  {
    key: 'inventory.view',
    group: 'Catalogue & inventory',
    label: 'View inventory',
    description: 'See stock, movements and low-stock products.',
  },
  {
    key: 'inventory.adjust',
    group: 'Catalogue & inventory',
    label: 'Adjust stock',
    description: 'Change stock counts, always with a reason.',
    sensitive: true,
    requires: ['inventory.view'],
  },
  {
    key: 'inventory.manage',
    group: 'Catalogue & inventory',
    label: 'Manage inventory records',
    description:
      'Batches, suppliers, purchases, capacity rules and blackout dates.',
    requires: ['inventory.view'],
  },
  {
    key: 'customers.view',
    group: 'Customers & CRM',
    label: 'View customers',
    description: 'See customer profiles and order history.',
  },
  {
    key: 'customers.manage',
    group: 'Customers & CRM',
    label: 'Manage customers',
    description: 'Edit customer details, tags and notes; block accounts.',
    requires: ['customers.view'],
  },
  {
    key: 'customers.export',
    group: 'Customers & CRM',
    label: 'Export customers',
    description: 'Download customer lists. Personal data leaves the console.',
    sensitive: true,
    requires: ['customers.view'],
  },
  {
    key: 'reviews.moderate',
    group: 'Customers & CRM',
    label: 'Moderate reviews and questions',
    description:
      'Publish or reject reviews; answer, add or hide product questions.',
  },
  {
    key: 'crm.manage',
    group: 'Customers & CRM',
    label: 'Manage leads',
    description: 'Work leads and inquiries, follow-ups and abandoned carts.',
  },
  {
    key: 'marketing.manage',
    group: 'Marketing & content',
    label: 'Manage marketing',
    description: 'Coupons, campaigns, newsletter and segments.',
  },
  {
    key: 'shipping.manage',
    group: 'Marketing & content',
    label: 'Manage delivery',
    description: 'Delivery zones, shipping rules, couriers and shipments.',
  },
  {
    key: 'content.manage',
    group: 'Marketing & content',
    label: 'Manage content',
    description: 'Homepage, banners, pages, blog, FAQs and SEO.',
  },
  {
    key: 'reports.view',
    group: 'Reports',
    label: 'View reports',
    description: 'Dashboards and reports (financial figures included).',
  },
  {
    key: 'notifications.manage',
    group: 'System',
    label: 'Manage notifications',
    description: 'Templates and delivery retries.',
  },
  {
    key: 'settings.manage',
    group: 'System',
    label: 'Manage settings',
    description:
      'Store settings and operational knobs (not credentials: those are the owner’s).',
    sensitive: true,
  },
  {
    key: 'audit.view',
    group: 'System',
    label: 'View audit log',
    description: 'Read who did what.',
  },
  {
    key: 'staff.manage',
    group: 'System',
    label: 'Manage team',
    description: 'Invite members and edit roles, within your own permissions.',
    sensitive: true,
  },
];

const isPermission = (value: unknown): value is Permission =>
  typeof value === 'string' &&
  (PERMISSIONS as readonly string[]).includes(value);

/** The saved keys this file still names, in catalogue order. */
export function normalisePermissions(values: readonly unknown[]): Permission[] {
  const given = new Set(values.filter(isPermission));
  return PERMISSIONS.filter((p) => given.has(p));
}

/** Keys in `wanted` that `holder` may not hand out (no escalation). */
export function beyondHolder(
  holder: readonly Permission[],
  wanted: readonly Permission[],
): Permission[] {
  const held = new Set(holder);
  return wanted.filter((p) => !held.has(p));
}

/** Keys whose prerequisites are missing from the same set. */
export function missingPrerequisites(
  set: readonly Permission[],
): { key: Permission; needs: Permission[] }[] {
  const has = new Set(set);
  return PERMISSION_CATALOGUE.filter(
    (info) => has.has(info.key) && info.requires?.some((r) => !has.has(r)),
  ).map((info) => ({
    key: info.key,
    needs: (info.requires ?? []).filter((r) => !has.has(r)),
  }));
}

export const permissionLabel = (key: Permission) =>
  PERMISSION_CATALOGUE.find((p) => p.key === key)?.label ?? key;

const only = (...keys: Permission[]) => keys;

/**
 * The roles the shop starts with (the owner is an account, not a role).
 * Seeded once, then the shop's own: renamed, edited or deleted. Nothing reads
 * a preset by name after that.
 */
export const PRESET_ROLES: readonly {
  name: string;
  description: string;
  permissions: readonly Permission[];
}[] = [
  {
    name: 'Super Admin',
    description:
      'Everything in the console except the owner’s own: credentials and ownership.',
    permissions: PERMISSIONS,
  },
  {
    name: 'Operations Manager',
    description: 'Runs the day: orders, stock, delivery and customers.',
    permissions: only(
      'orders.view',
      'orders.manage',
      'orders.cancel',
      'returns.manage',
      'products.view',
      'inventory.view',
      'inventory.adjust',
      'inventory.manage',
      'shipping.manage',
      'customers.view',
      'reports.view',
      'payments.view',
    ),
  },
  {
    name: 'Order Manager',
    description: 'Confirms, prepares and ships orders.',
    permissions: only(
      'orders.view',
      'orders.manage',
      'orders.cancel',
      'returns.manage',
      'customers.view',
    ),
  },
  {
    name: 'Inventory Manager',
    description: 'Keeps stock, batches and suppliers right.',
    permissions: only(
      'products.view',
      'inventory.view',
      'inventory.adjust',
      'inventory.manage',
    ),
  },
  {
    name: 'Marketing Manager',
    description: 'Coupons, campaigns, newsletter and reports.',
    permissions: only(
      'products.view',
      'marketing.manage',
      'crm.manage',
      'reports.view',
      'customers.view',
    ),
  },
  {
    name: 'Customer Support',
    description: 'Answers customers: orders, details, reviews.',
    permissions: only(
      'orders.view',
      'customers.view',
      'customers.manage',
      'reviews.moderate',
      'crm.manage',
      'returns.manage',
    ),
  },
  {
    name: 'Finance Manager',
    description: 'Payments, refunds and financial reports.',
    permissions: only(
      'orders.view',
      'payments.view',
      'payments.refund',
      'reports.view',
      'audit.view',
    ),
  },
  {
    name: 'Content Manager',
    description: 'Homepage, pages, blog and catalogue copy.',
    permissions: only('products.view', 'products.manage', 'content.manage'),
  },
  {
    name: 'Delivery Manager',
    description: 'Zones, couriers and shipments.',
    permissions: only('orders.view', 'orders.manage', 'shipping.manage'),
  },
];
