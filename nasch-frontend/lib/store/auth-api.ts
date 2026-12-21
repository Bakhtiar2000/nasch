import { baseApi, unwrap } from "./base-api";
import type { SessionUser } from "../permissions";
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
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      transformResponse: unwrap as (r: unknown) => AuthResult,
    }),
    register: b.mutation<
      AuthResult,
      Omit<RegisterInput, "email"> & { email?: string }
    >({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
      transformResponse: unwrap as (r: unknown) => AuthResult,
    }),
    logout: b.mutation<void, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
    }),
    forgotPassword: b.mutation<void, ForgotInput>({
      query: (body) => ({ url: "/auth/forgot-password", method: "POST", body }),
    }),
    resetPassword: b.mutation<void, ResetInput>({
      query: (body) => ({ url: "/auth/reset-password", method: "POST", body }),
    }),
    acceptInvite: b.mutation<
      void,
      { token: string } & Pick<AcceptInviteInput, "password">
    >({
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
} = authApi;
