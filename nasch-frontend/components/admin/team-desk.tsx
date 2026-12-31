"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  groupPermissions,
  inviteSchema,
  roleSchema,
  togglePermission,
  type InviteValues,
  type PermissionInfo,
  type RoleValues,
} from "@/lib/admin/team";
import { formatDhakaDateTime } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useDeleteRoleMutation,
  useInviteMemberMutation,
  useMembersQuery,
  usePermissionCatalogueQuery,
  useResendInviteMutation,
  useResetMemberTwoFactorMutation,
  useRolesQuery,
  useSaveRoleMutation,
  useUpdateMemberMutation,
  type Member,
  type TeamRole,
} from "@/lib/store/team-api";

const STATUS: Record<Member["status"], string> = {
  ACTIVE: "Active",
  INACTIVE: "Switched off",
  BLOCKED: "Blocked",
  INVITED: "Invited",
};

/**
 * Who works in the console and what each role may do (M-06, D-06). The API
 * enforces every rule: the owner is never restricted, nobody grants more
 * than they hold, a role still held cannot be deleted.
 */
export function TeamDesk() {
  return (
    <div className="space-y-10">
      <h1 className="font-display text-3xl font-semibold">Team</h1>
      <Members />
      <Roles />
    </div>
  );
}

function Members() {
  const me = useAppSelector((s) => s.auth.user);
  const members = useMembersQuery();
  const roles = useRolesQuery();
  const [update] = useUpdateMemberMutation();
  const [resend] = useResendInviteMutation();
  const [resetTwoFactor] = useResetMemberTwoFactorMutation();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: done });
    } catch (e) {
      setMsg({ ok: false, text: apiMessage(e, "That did not work") });
    }
  };

  return (
    <section aria-labelledby="members" className="space-y-4">
      <h2 id="members" className="text-xl font-semibold">
        Members
      </h2>
      <Invite roles={roles.data ?? []} />
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={msg.ok ? "text-sm" : "text-sm text-burgundy"}
        >
          {msg.text}
        </p>
      ) : null}
      {members.isLoading ? (
        <p>Loading…</p>
      ) : members.isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(members.error, "Could not load the team")}
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-biscuit text-left">
              <th className="py-2 font-medium">Person</th>
              <th className="py-2 font-medium">Role</th>
              <th className="py-2 font-medium">Status</th>
              <th className="py-2 font-medium">Last active</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {(members.data ?? []).map((m) => {
              const fixed = m.role === "OWNER" || m.id === me?.id;
              return (
                <tr key={m.id} className="border-b border-biscuit/60">
                  <td className="py-2">
                    <span className="font-medium">{m.fullName}</span>
                    <span className="block text-cocoa/70">
                      {m.email ?? m.phone}
                    </span>
                  </td>
                  <td className="py-2">
                    {m.role === "OWNER" ? (
                      "Owner"
                    ) : fixed ? (
                      (m.teamRole?.name ?? "—")
                    ) : (
                      <Select
                        aria-label={`Role of ${m.fullName}`}
                        value={m.teamRoleId ?? ""}
                        onChange={(e) =>
                          act(
                            () =>
                              update({
                                id: m.id,
                                roleId: e.target.value,
                              }).unwrap(),
                            `${m.fullName} is now ${roles.data?.find((r) => r.id === e.target.value)?.name ?? "updated"}`,
                          )
                        }
                        className="w-auto"
                      >
                        {(roles.data ?? []).map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </td>
                  <td className="py-2">
                    <Badge>{STATUS[m.status]}</Badge>
                    {m.totpEnabledAt ? (
                      <span className="ml-2 text-xs text-cocoa/70">
                        2-step on
                      </span>
                    ) : null}
                    {m.totpEnabledAt && !fixed ? (
                      <Button
                        size="sm"
                        variant="link"
                        className="ml-2 h-auto px-0 text-xs"
                        onClick={() => {
                          if (
                            confirm(
                              `Reset two-factor sign-in for ${m.fullName}? Use this when they lost their phone. They are signed out everywhere and set it up again after signing in with their password.`,
                            )
                          )
                            void act(
                              () => resetTwoFactor(m.id).unwrap(),
                              `Two-factor sign-in reset for ${m.fullName}`,
                            );
                        }}
                      >
                        Reset
                      </Button>
                    ) : null}
                  </td>
                  <td className="py-2 text-cocoa/70">
                    {m.lastActiveAt
                      ? formatDhakaDateTime(m.lastActiveAt)
                      : "Never"}
                  </td>
                  <td className="py-2 text-right">
                    {fixed ? null : m.status === "INVITED" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          act(
                            () => resend(m.id).unwrap(),
                            `A new invitation went to ${m.email}`,
                          )
                        }
                      >
                        Resend invitation
                      </Button>
                    ) : m.status === "ACTIVE" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (
                            confirm(
                              `Switch off ${m.fullName}? They are signed out and cannot sign in until switched back on.`,
                            )
                          )
                            void act(
                              () =>
                                update({
                                  id: m.id,
                                  status: "INACTIVE",
                                }).unwrap(),
                              `${m.fullName} is switched off`,
                            );
                        }}
                      >
                        Switch off
                      </Button>
                    ) : m.status === "INACTIVE" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          act(
                            () =>
                              update({ id: m.id, status: "ACTIVE" }).unwrap(),
                            `${m.fullName} is back on`,
                          )
                        }
                      >
                        Switch on
                      </Button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Invite({ roles }: { roles: TeamRole[] }) {
  const [invite, inviting] = useInviteMemberMutation();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { fullName: "", email: "", roleId: "" },
  });
  const e = form.formState.errors;
  return (
    <form
      noValidate
      className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-4 sm:grid-cols-[1fr_1fr_1fr_auto]"
      onSubmit={form.handleSubmit(async (v) => {
        setMsg(null);
        try {
          await invite(v).unwrap();
          setMsg({
            ok: true,
            text: `Invitation sent to ${v.email}. The link works for 7 days.`,
          });
          form.reset();
        } catch (err) {
          setMsg({ ok: false, text: apiMessage(err, "Could not invite") });
        }
      })}
    >
      <Field id="i-name" label="Full name" error={e.fullName?.message}>
        <Input id="i-name" autoComplete="off" {...form.register("fullName")} />
      </Field>
      <Field id="i-email" label="Email" error={e.email?.message}>
        <Input
          id="i-email"
          type="email"
          autoComplete="off"
          {...form.register("email")}
        />
      </Field>
      <Field id="i-role" label="Role" error={e.roleId?.message}>
        <Select id="i-role" {...form.register("roleId")}>
          <option value="">Choose…</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex items-end">
        <Button type="submit" disabled={inviting.isLoading}>
          Invite
        </Button>
      </div>
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={`text-sm sm:col-span-4 ${msg.ok ? "" : "text-burgundy"}`}
        >
          {msg.text}
        </p>
      ) : null}
    </form>
  );
}

function Roles() {
  const roles = useRolesQuery();
  const catalogue = usePermissionCatalogueQuery();
  const [editing, setEditing] = useState<TeamRole | "new" | null>(null);
  const [remove] = useDeleteRoleMutation();
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <section aria-labelledby="roles" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="roles" className="text-xl font-semibold">
          Roles
        </h2>
        {editing ? null : (
          <Button size="sm" onClick={() => setEditing("new")}>
            New role
          </Button>
        )}
      </div>
      {editing && catalogue.data ? (
        <RoleForm
          key={editing === "new" ? "new" : editing.id}
          role={editing === "new" ? null : editing}
          catalogue={catalogue.data}
          onDone={() => setEditing(null)}
        />
      ) : null}
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {roles.isLoading ? (
        <p>Loading…</p>
      ) : roles.isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(roles.error, "Could not load roles")}
        </p>
      ) : (
        <ul className="divide-y divide-biscuit rounded-lg border border-biscuit">
          {(roles.data ?? []).map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm"
            >
              <span className="flex-1">
                <span className="font-medium">{r.name}</span>
                <span className="block text-cocoa/70">
                  {r.permissions.length}{" "}
                  {r.permissions.length === 1 ? "permission" : "permissions"} ·{" "}
                  {r.memberCount} {r.memberCount === 1 ? "member" : "members"}
                  {r.description ? ` · ${r.description}` : ""}
                </span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={r.memberCount > 0}
                title={
                  r.memberCount > 0
                    ? "Move its members to another role first"
                    : undefined
                }
                onClick={async () => {
                  if (!confirm(`Delete the role "${r.name}"?`)) return;
                  setProblem(null);
                  try {
                    await remove(r.id).unwrap();
                  } catch (e) {
                    setProblem(apiMessage(e, "Could not delete the role"));
                  }
                }}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RoleForm({
  role,
  catalogue,
  onDone,
}: {
  role: TeamRole | null;
  catalogue: PermissionInfo[];
  onDone: () => void;
}) {
  const form = useForm<RoleValues>({
    resolver: zodResolver(roleSchema),
    defaultValues: {
      name: role?.name ?? "",
      description: role?.description ?? "",
    },
  });
  const [perms, setPerms] = useState<string[]>(role?.permissions ?? []);
  const [save, saving] = useSaveRoleMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const e = form.formState.errors;

  return (
    <form
      noValidate
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-4"
      onSubmit={form.handleSubmit(async (v) => {
        setProblem(null);
        try {
          await save({ id: role?.id, ...v, permissions: perms }).unwrap();
          onDone();
        } catch (err) {
          setProblem(apiMessage(err, "Could not save the role"));
        }
      })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="r-name" label="Name" error={e.name?.message}>
          <Input id="r-name" {...form.register("name")} />
        </Field>
        <Field
          id="r-desc"
          label="Description (optional)"
          error={e.description?.message}
        >
          <Input id="r-desc" {...form.register("description")} />
        </Field>
      </div>
      <p className="text-xs text-cocoa/70">
        Ticking a permission also ticks what it needs. You can only grant
        permissions you hold yourself.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {groupPermissions(catalogue).map((g) => (
          <fieldset key={g.group} className="space-y-1.5">
            <legend className="mb-1 text-sm font-semibold">{g.group}</legend>
            {g.items.map((p) => (
              <label key={p.key} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-cocoa"
                  checked={perms.includes(p.key)}
                  onChange={(ev) =>
                    setPerms(
                      togglePermission(
                        perms,
                        p.key,
                        ev.target.checked,
                        catalogue,
                      ),
                    )
                  }
                />
                <span>
                  <span className="font-medium">
                    {p.label}
                    {p.sensitive ? (
                      <span className="ml-1 text-xs text-burgundy">
                        sensitive
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-cocoa/70">{p.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving.isLoading}>
          {saving.isLoading ? "Saving…" : "Save role"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
