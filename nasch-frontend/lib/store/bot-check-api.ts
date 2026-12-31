import { baseApi, unwrap } from "./base-api";

/** GET /bot-check: the Turnstile site key, or null while the check is off (D-93). */
export const botCheckApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    botCheckConfig: b.query<{ siteKey: string | null }, void>({
      query: () => "/bot-check",
      transformResponse: unwrap as (r: unknown) => { siteKey: string | null },
      keepUnusedDataFor: 600,
    }),
  }),
});

export const { useBotCheckConfigQuery } = botCheckApi;
