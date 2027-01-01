import { baseApi, unwrap } from "./base-api";
import type { SessionUser } from "../permissions";
import { withoutBotCheck, type WithBotCheck } from "../bot-check";
import type {
  AcceptInviteInput,
  ForgotInput,
  LoginInput,
  RegisterInput,
  ResetInput,
} from "../auth.schema";

interface AuthResult {
  accessToken: string;
  user: SessionUser;
}

export const authApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    me: b.query<SessionUser, void>({
      query: () => "/users/me",
      transformResponse: unwrap as (r: unknown) => SessionUser,
      providesTags: ["Me"],
    }),
    login: b.mutation<AuthResult, LoginInput>({
      // Notices (D-110): The form asks for a code or shows why, beside the fields.
      extraOptions: { notify: "success" },
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      transformResponse: unwrap as (r: unknown) => AuthResult,
    }),
    register: b.mutation<
      AuthResult,
      WithBotCheck<Omit<RegisterInput, "email"> & { email?: string }>
    >({
      // Notices (D-110): The form asks for a code or shows why, beside the fields.
      extraOptions: { notify: "success" },
      query: (arg) => ({
        url: "/auth/register",
        method: "POST",
        ...withoutBotCheck(arg),
      }),
      transformResponse: unwrap as (r: unknown) => AuthResult,
    }),
    logout: b.mutation<void, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
    }),
    forgotPassword: b.mutation<void, WithBotCheck<ForgotInput>>({
      // Notices (D-110): The form shows why, beside the fields.
      extraOptions: { notify: "success" },
      query: (arg) => ({
        url: "/auth/forgot-password",
        method: "POST",
        ...withoutBotCheck(arg),
      }),
    }),
    resetPassword: b.mutation<void, ResetInput>({
      // Notices (D-110): The form shows why, beside the fields.
      extraOptions: { notify: "success" },
      query: (body) => ({ url: "/auth/reset-password", method: "POST", body }),
    }),
    // Staff two-factor (TOTP). Begin returns the secret once; it is never
    // stored by the browser, only shown until the code is confirmed.
    beginTwoFactor: b.mutation<{ otpauthUrl: string; secret: string }, void>({
      query: () => ({ url: "/auth/2fa/begin", method: "POST" }),
      transformResponse: unwrap as (r: unknown) => {
        otpauthUrl: string;
        secret: string;
      },
    }),
    /** Turns it on and returns the recovery codes, shown once (D-98). */
    confirmTwoFactor: b.mutation<{ recoveryCodes: string[] }, { code: string }>(
      {
        query: (body) => ({ url: "/auth/2fa/confirm", method: "POST", body }),
        transformResponse: unwrap as (r: unknown) => {
          recoveryCodes: string[];
        },
        invalidatesTags: ["Me"],
      },
    ),
    twoFactorStatus: b.query<
      { enabled: boolean; recoveryCodesLeft: number },
      void
    >({
      query: () => "/auth/2fa",
      transformResponse: unwrap as (r: unknown) => {
        enabled: boolean;
        recoveryCodesLeft: number;
      },
      providesTags: ["Me"],
    }),
    regenerateRecoveryCodes: b.mutation<
      { recoveryCodes: string[] },
      { password: string; code: string }
    >({
      query: (body) => ({
        url: "/auth/2fa/recovery-codes",
        method: "POST",
        body,
      }),
      transformResponse: unwrap as (r: unknown) => { recoveryCodes: string[] },
      invalidatesTags: ["Me"],
    }),
    disableTwoFactor: b.mutation<void, { password: string; code: string }>({
      query: (body) => ({ url: "/auth/2fa/disable", method: "POST", body }),
      invalidatesTags: ["Me"],
    }),
    acceptInvite: b.mutation<
      void,
      { token: string } & Pick<AcceptInviteInput, "password">
    >({
      // Notices (D-110): The form shows why, beside the fields.
      extraOptions: { notify: "success" },
      query: (body) => ({ url: "/team/accept-invite", method: "POST", body }),
    }),
  }),
});

export const {
  useMeQuery,
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useAcceptInviteMutation,
  useBeginTwoFactorMutation,
  useConfirmTwoFactorMutation,
  useDisableTwoFactorMutation,
  useTwoFactorStatusQuery,
  useRegenerateRecoveryCodesMutation,
} = authApi;
