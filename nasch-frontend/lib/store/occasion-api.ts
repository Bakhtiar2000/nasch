import type { OccasionValues } from "@/lib/occasion.schema";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

/** One of the signed-in customer's own occasion reminders (D-100). */
export interface Occasion {
  id: string;
  label: string;
  month: number;
  day: number;
  daysBefore: number;
  lastSentYear: number | null;
  createdAt: string;
}

export const occasionApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    occasions: b.query<Occasion[], void>({
      query: () => "/users/me/occasions",
      transformResponse: cast<Occasion[]>(),
      providesTags: ["Occasions"],
    }),
    addOccasion: b.mutation<Occasion, OccasionValues>({
      query: (body) => ({ url: "/users/me/occasions", method: "POST", body }),
      transformResponse: cast<Occasion>(),
      invalidatesTags: ["Occasions"],
    }),
    removeOccasion: b.mutation<void, string>({
      query: (id) => ({
        url: `/users/me/occasions/${encodeURIComponent(id)}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Occasions"],
    }),
  }),
});

export const {
  useOccasionsQuery,
  useAddOccasionMutation,
  useRemoveOccasionMutation,
} = occasionApi;
