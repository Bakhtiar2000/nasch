import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

/** A reward the customer's code earned (D-105): a single-use coupon. */
export interface ReferralRewardRow {
  id: string;
  amount: string;
  createdAt: string;
  code: string | null;
  endsAt: string | null;
  state: "READY" | "USED" | "EXPIRED";
}

/** The signed-in customer's referral code and its terms today. */
export interface Referral {
  enabled: boolean;
  code: string | null;
  link: string | null;
  percent: number;
  maxDiscount: number | null;
  reward: number;
  rewardMinSubtotal: number | null;
  holdDays: number;
  pending: number;
  rewards: ReferralRewardRow[];
}

export const referralApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    referral: b.query<Referral, void>({
      query: () => "/users/me/referral",
      transformResponse: cast<Referral>(),
      providesTags: ["Referral"],
    }),
    joinReferral: b.mutation<Referral, void>({
      query: () => ({ url: "/users/me/referral", method: "POST" }),
      transformResponse: cast<Referral>(),
      invalidatesTags: ["Referral"],
    }),
  }),
});

export const { useReferralQuery, useJoinReferralMutation } = referralApi;
