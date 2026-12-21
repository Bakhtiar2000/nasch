import { UserRole } from 'src/generated/prisma';
import { PERMISSIONS, type Permission } from './permissions';
import { permissionsOf } from './access';
import {
  assertCanAssignRole,
  assertCanEditRole,
  assertCanManageMember,
  assertPrerequisites,
} from './team-rules';

const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as { getStatus(): number }).getStatus();
  }
  return 200;
};

const owner = {
  id: 'owner',
  role: UserRole.OWNER,
  permissions: [...PERMISSIONS],
};
const manager = {
  id: 'manager',
  role: UserRole.STAFF,
  teamRoleId: 'role-managers',
  permissions: ['staff.manage', 'orders.view', 'orders.manage'] as Permission[],
};
const fulfilmentMember = {
  id: 'packer',
  role: UserRole.STAFF,
  rolePermissions: ['orders.view', 'orders.manage'],
};
const administrator = {
  id: 'admin',
  role: UserRole.STAFF,
  rolePermissions: [...PERMISSIONS],
};

describe('permissionsOf', () => {
  it('gives the owner everything, a customer nothing', () => {
    expect(permissionsOf(UserRole.OWNER, null)).toEqual([...PERMISSIONS]);
    expect(permissionsOf(UserRole.CUSTOMER, ['orders.view'])).toEqual([]);
  });

  it('gives a team member exactly their role, dropping keys nobody knows', () => {
    expect(
      permissionsOf(UserRole.STAFF, [
        'orders.manage',
        'retired.key',
        'orders.view',
      ]),
    ).toEqual(['orders.view', 'orders.manage']);
  });

  it('gives a team member with no role nothing', () => {
    expect(permissionsOf(UserRole.STAFF, null)).toEqual([]);
  });
});

describe('assertCanManageMember', () => {
  it('lets a manager change someone who can do no more than they can', () => {
    expect(status(() => assertCanManageMember(manager, fulfilmentMember))).toBe(
      200,
    );
  });

  it('never lets anyone change their own access', () => {
    expect(
      status(() =>
        assertCanManageMember(manager, {
          id: 'manager',
          role: UserRole.STAFF,
          rolePermissions: [],
        }),
      ),
    ).toBe(403);
  });

  it('never lets anyone touch the owner', () => {
    expect(
      status(() =>
        assertCanManageMember(owner, {
          id: 'other-owner',
          role: UserRole.OWNER,
          rolePermissions: null,
        }),
      ),
    ).toBe(403);
  });

  it('refuses a manager changing someone who can do more than they can', () => {
    expect(status(() => assertCanManageMember(manager, administrator))).toBe(
      403,
    );
  });

  it('lets the owner change anyone on the team', () => {
    expect(status(() => assertCanManageMember(owner, administrator))).toBe(200);
  });

  it('answers 404 for an account that is not on the team', () => {
    expect(
      status(() =>
        assertCanManageMember(owner, {
          id: 'shopper',
          role: UserRole.CUSTOMER,
          rolePermissions: null,
        }),
      ),
    ).toBe(404);
  });
});

describe('no escalation', () => {
  it('refuses giving a role with a permission the giver lacks', () => {
    expect(() => assertCanAssignRole(manager, ['payments.refund'])).toThrow(
      /Refunds and cash records/,
    );
  });

  it('allows giving a role within the giver’s own permissions', () => {
    expect(status(() => assertCanAssignRole(manager, ['orders.view']))).toBe(
      200,
    );
  });

  it('refuses editing the role the editor holds', () => {
    expect(
      status(() =>
        assertCanEditRole(
          manager,
          { id: 'role-managers', permissions: ['orders.view'] },
          ['orders.view'],
        ),
      ),
    ).toBe(403);
  });

  it('refuses widening a role beyond the editor, or editing one already beyond them', () => {
    const fulfilment = { id: 'role-f', permissions: ['orders.view'] };
    expect(
      status(() => assertCanEditRole(manager, fulfilment, ['settings.manage'])),
    ).toBe(403);
    expect(
      status(() =>
        assertCanEditRole(
          manager,
          { id: 'role-admin', permissions: [...PERMISSIONS] },
          ['orders.view'],
        ),
      ),
    ).toBe(403);
  });

  it('lets the owner edit any role, their own role included', () => {
    expect(
      status(() =>
        assertCanEditRole(
          { ...owner, teamRoleId: null },
          { id: 'role-admin', permissions: [...PERMISSIONS] },
          ['orders.view'],
        ),
      ),
    ).toBe(200);
  });
});

describe('assertPrerequisites', () => {
  it('refuses "Process orders" without "View orders"', () => {
    expect(() => assertPrerequisites(['orders.manage'])).toThrow(/View orders/);
  });

  it('accepts a set whose prerequisites are present', () => {
    expect(
      status(() => assertPrerequisites(['orders.view', 'orders.manage'])),
    ).toBe(200);
  });
});
