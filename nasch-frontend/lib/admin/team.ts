import { z } from "zod";

/**
 * Console helpers for the team and integrations screens (M-06). The API
 * decides who may grant what (nobody grants more than they hold, the owner
 * is never restricted); these only shape the forms.
 */

export interface PermissionInfo {
  key: string;
  group: string;
  label: string;
  description: string;
  sensitive?: boolean;
  requires?: string[];
}

/** The catalogue in its own group order, as the role editor lists it. */
export function groupPermissions(
  catalogue: readonly PermissionInfo[],
): { group: string; items: PermissionInfo[] }[] {
  const groups: { group: string; items: PermissionInfo[] }[] = [];
  for (const p of catalogue) {
    let g = groups.find((x) => x.group === p.group);
    if (!g) groups.push((g = { group: p.group, items: [] }));
    g.items.push(p);
  }
  return groups;
}

/**
 * Turning a permission on also turns on what it needs; turning one off also
 * turns off what needs it. The API refuses a role that breaks either rule.
 */
export function togglePermission(
  selected: string[],
  key: string,
  on: boolean,
  catalogue: readonly PermissionInfo[],
): string[] {
  const set = new Set(selected);
  const byKey = new Map(catalogue.map((p) => [p.key, p]));
  if (on) {
    const add = (k: string) => {
      if (set.has(k)) return;
      set.add(k);
      for (const r of byKey.get(k)?.requires ?? []) add(r);
    };
    add(key);
  } else {
    const drop = (k: string) => {
      if (!set.delete(k)) return;
      for (const p of catalogue) if (p.requires?.includes(k)) drop(p.key);
    };
    drop(key);
  }
  return catalogue.map((p) => p.key).filter((k) => set.has(k));
}

export const inviteSchema = z.object({
  fullName: z.string().trim().min(2, "Their full name").max(80),
  email: z.string().trim().toLowerCase().email("An email address"),
  roleId: z.string().min(1, "Choose a role"),
});
export type InviteValues = z.infer<typeof inviteSchema>;

export const roleSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(50),
  description: z.string().trim().max(200),
});
export type RoleValues = z.infer<typeof roleSchema>;

export interface IntegrationField {
  key: string;
  label: string;
  secret: boolean;
  required: boolean;
  value: string | null;
  isSet: boolean;
}

/**
 * What to send for an integration: plain fields as typed (blank clears);
 * a secret only when typed or explicitly cleared — a blank secret keeps the
 * stored one, which the browser never sees.
 */
export function integrationValues(
  fields: IntegrationField[],
  typed: Record<string, string>,
  cleared: Set<string>,
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const f of fields) {
    const v = (typed[f.key] ?? "").trim();
    if (f.secret) {
      if (cleared.has(f.key)) out[f.key] = null;
      else if (v) out[f.key] = v;
    } else out[f.key] = v || null;
  }
  return out;
}

/** Required plain fields still empty, which block switching it on. */
export function missingRequired(
  fields: IntegrationField[],
  typed: Record<string, string>,
): string[] {
  return fields
    .filter((f) => f.required && !(typed[f.key] ?? "").trim())
    .map((f) => f.label);
}
