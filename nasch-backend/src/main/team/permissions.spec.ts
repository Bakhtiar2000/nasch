import {
  beyondHolder,
  missingPrerequisites,
  normalisePermissions,
  PERMISSION_CATALOGUE,
  PERMISSIONS,
  PRESET_ROLES,
} from './permissions';

describe('the permission catalogue (D-06)', () => {
  it('describes every permission exactly once, and nothing else', () => {
    expect(PERMISSION_CATALOGUE.map((p) => p.key).sort()).toEqual(
      [...PERMISSIONS].sort(),
    );
  });

  it('names prerequisites that are themselves permissions', () => {
    for (const info of PERMISSION_CATALOGUE) {
      for (const needed of info.requires ?? [])
        expect(PERMISSIONS).toContain(needed);
    }
  });

  it('has no duplicate keys', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it('flags money, export and access changes as sensitive', () => {
    const sensitive = PERMISSION_CATALOGUE.filter((p) => p.sensitive).map(
      (p) => p.key,
    );
    expect(sensitive).toEqual(
      expect.arrayContaining([
        'payments.refund',
        'inventory.adjust',
        'customers.export',
        'staff.manage',
        'orders.override',
      ]),
    );
  });
});

describe('presets', () => {
  it('start with the nine non-owner roles of the brief', () => {
    expect(PRESET_ROLES.map((r) => r.name)).toEqual([
      'Super Admin',
      'Operations Manager',
      'Order Manager',
      'Inventory Manager',
      'Marketing Manager',
      'Customer Support',
      'Finance Manager',
      'Content Manager',
      'Delivery Manager',
    ]);
  });

  it('satisfy their own prerequisites and use only known keys', () => {
    for (const role of PRESET_ROLES) {
      expect(missingPrerequisites(role.permissions)).toEqual([]);
      expect(normalisePermissions(role.permissions)).toHaveLength(
        role.permissions.length,
      );
    }
  });
});

describe('helpers', () => {
  it('drops keys the catalogue no longer names', () => {
    expect(normalisePermissions(['orders.view', 'retired.thing', 5])).toEqual([
      'orders.view',
    ]);
  });

  it('finds what a holder cannot hand out', () => {
    expect(
      beyondHolder(['orders.view'], ['orders.view', 'payments.refund']),
    ).toEqual(['payments.refund']);
  });

  it('reports missing prerequisites', () => {
    expect(missingPrerequisites(['payments.refund'])).toEqual([
      { key: 'payments.refund', needs: ['payments.view'] },
    ]);
  });
});
