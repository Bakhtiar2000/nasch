import type { IntegrationField, PermissionInfo } from "@/lib/admin/team";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

export interface Member {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: "STAFF" | "OWNER" | "CUSTOMER";
  status: "ACTIVE" | "INACTIVE" | "BLOCKED" | "INVITED";
  lastActiveAt: string | null;
  createdAt: string;
  totpEnabledAt: string | null;
  teamRoleId: string | null;
  teamRole: { id: string; name: string } | null;
}

export interface TeamRole {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  memberCount: number;
}

export interface Integration {
  key: string;
  label: string;
  enabled: boolean;
  fields: IntegrationField[];
}

export const teamApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    permissionCatalogue: b.query<PermissionInfo[], void>({
      query: () => "/team/permissions",
      transformResponse: cast<PermissionInfo[]>(),
    }),
    members: b.query<Member[], void>({
      query: () => "/team/members",
      transformResponse: cast<Member[]>(),
      providesTags: ["TeamMembers"],
    }),
    inviteMember: b.mutation<
      { id: string },
      { fullName: string; email: string; roleId: string }
    >({
      query: (body) => ({ url: "/team/invite", method: "POST", body }),
      transformResponse: cast<{ id: string }>(),
      invalidatesTags: ["TeamMembers", "TeamRoles"],
    }),
    resendInvite: b.mutation<unknown, string>({
      query: (id) => ({
        url: `/team/members/${id}/resend-invite`,
        method: "POST",
      }),
    }),
    resetMemberTwoFactor: b.mutation<unknown, string>({
      query: (id) => ({
        url: `/team/members/${id}/reset-two-factor`,
        method: "POST",
      }),
      invalidatesTags: ["TeamMembers"],
    }),
    updateMember: b.mutation<
      unknown,
      { id: string; roleId?: string; status?: "ACTIVE" | "INACTIVE" }
    >({
      query: ({ id, ...body }) => ({
        url: `/team/members/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["TeamMembers", "TeamRoles"],
    }),
    roles: b.query<TeamRole[], void>({
      query: () => "/team/roles",
      transformResponse: cast<TeamRole[]>(),
      providesTags: ["TeamRoles"],
    }),
    saveRole: b.mutation<
      TeamRole,
      { id?: string; name: string; description: string; permissions: string[] }
    >({
      query: ({ id, ...body }) => ({
        url: id ? `/team/roles/${id}` : "/team/roles",
        method: id ? "PUT" : "POST",
        body,
      }),
      transformResponse: cast<TeamRole>(),
      invalidatesTags: ["TeamRoles"],
    }),
    deleteRole: b.mutation<unknown, string>({
      query: (id) => ({ url: `/team/roles/${id}`, method: "DELETE" }),
      invalidatesTags: ["TeamRoles"],
    }),
    integrations: b.query<Integration[], void>({
      query: () => "/integrations",
      transformResponse: cast<Integration[]>(),
      providesTags: ["Integrations"],
    }),
    saveIntegration: b.mutation<
      Integration,
      { key: string; values: Record<string, string | null>; enabled: boolean }
    >({
      query: ({ key, ...body }) => ({
        url: `/integrations/${key}`,
        method: "PUT",
        body,
      }),
      transformResponse: cast<Integration>(),
      invalidatesTags: ["Integrations"],
    }),
  }),
});

export const {
  usePermissionCatalogueQuery,
  useMembersQuery,
  useInviteMemberMutation,
  useResendInviteMutation,
  useResetMemberTwoFactorMutation,
  useUpdateMemberMutation,
  useRolesQuery,
  useSaveRoleMutation,
  useDeleteRoleMutation,
  useIntegrationsQuery,
  useSaveIntegrationMutation,
} = teamApi;
