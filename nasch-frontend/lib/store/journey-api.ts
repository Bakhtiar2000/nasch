import type { JourneyFacts } from "@/lib/coco/pick";
import { baseApi, unwrap } from "./base-api";

const facts = unwrap as (r: unknown) => JourneyFacts;

/**
 * What Coco knows when he greets someone (D-117): the signed-in account's
 * own facts, or a guest browser's own order by its random visitor id (in a
 * POST body, so it never sits in a URL).
 */
export const journeyApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    journeyMe: b.query<JourneyFacts, string>({
      // The argument is the account id: another account never sees these.
      query: () => "/journey/me",
      transformResponse: facts,
      keepUnusedDataFor: 60,
    }),
    journeyGuest: b.query<JourneyFacts, string>({
      query: (visitorId) => ({
        url: "/journey/guest",
        method: "POST",
        body: { visitorId },
      }),
      transformResponse: facts,
      keepUnusedDataFor: 60,
    }),
  }),
});

export const { useJourneyMeQuery, useJourneyGuestQuery } = journeyApi;
