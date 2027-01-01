import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import type { RootState } from "./store";
import { signedOut, tokenRefreshed } from "./auth-slice";
import { getCartToken } from "../cart/token";
import { visitorIdForBasket } from "../analytics/client";
import { toast } from "../toast";
import { messageOf, noticeFor, type ApiExtra } from "./notices";

/** The browser only talks to its own origin; next.config rewrites /backend → the API. */
export const API_BASE = "/backend";

const raw = fetchBaseQuery({
  baseUrl: API_BASE,
  credentials: "include",
  prepareHeaders: (headers, { getState, endpoint }) => {
    const token = (getState() as RootState).auth.accessToken;
    if (token) headers.set("authorization", `Bearer ${token}`);
    const cart = getCartToken();
    if (cart) headers.set("x-cart-token", cart);
    // A guest basket remembers its browser, so the console can name it
    // once the browser is known (D-114). Only on "add to basket".
    if (endpoint === "addToCart" && !token) {
      const visitor = visitorIdForBasket();
      if (visitor) headers.set("x-visitor-id", visitor);
    }
    return headers;
  },
});

/** The backend wraps everything as { data, message, … }; callers see `data`. */
/**
 * The payload of a `sendResponse` envelope. An envelope without `data` means
 * none (older API builds dropped a null `data` key): never hand the envelope
 * itself to a component as if it were the record.
 */
const unwrap = (r: unknown) => {
  if (!r || typeof r !== "object") return r;
  if ("data" in r) return (r as { data: unknown }).data;
  return "success" in r && "statusCode" in r ? null : r;
};

let refreshing: Promise<string | null> | null = null;

/** One refresh at a time: racing tabs/requests share it (the server also has a grace window). */
export function refreshAccessToken(
  call: (a: FetchArgs) => PromiseLike<{ data?: unknown }>,
): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const res = await call({ url: "/auth/refresh", method: "POST" });
      return (
        (res.data as { data?: { accessToken?: string } } | undefined)?.data
          ?.accessToken ?? null
      );
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

const SKIP_REAUTH = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/otp",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/team/accept-invite",
];

const withReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extra) => {
  let result = await raw(args, api, extra);
  const url = typeof args === "string" ? args : args.url;
  if (
    result.error?.status === 401 &&
    !SKIP_REAUTH.some((p) => url.startsWith(p))
  ) {
    const token = await refreshAccessToken((a) =>
      Promise.resolve(raw(a, api, extra)),
    );
    if (token) {
      api.dispatch(tokenRefreshed(token));
      result = await raw(args, api, extra);
    } else {
      api.dispatch(signedOut());
    }
  }
  return result;
};

/**
 * Every change ends in a notice with the API's message (D-110): see
 * `notices.ts` for who is told what, and `extraOptions.notify` per endpoint.
 */
const withNotices: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  ApiExtra
> = async (args, api, extra) => {
  const result = await withReauth(args, api, extra);
  const method = typeof args === "string" ? "GET" : (args.method ?? "GET");
  const notice = noticeFor(api.type, method, result, extra?.notify);
  if (notice) toast(notice.text, notice.tone);
  return result;
};

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: withNotices,
  tagTypes: [
    "Integrations",
    "Content",
    "Banners",
    "HomeSections",
    "Redirects",
    "Menus",
    "Campaigns",
    "Customers",
    "Leads",
    "Quotes",
    "Wishlist",
    "StockAlerts",
    "Occasions",
    "Referral",
    "Reviews",
    "Returns",
    "Suppliers",
    "Purchases",
    "Lots",
    "StockTakes",
    "Me",
    "Addresses",
    "TeamMembers",
    "TeamRoles",
    "Settings",
    "Products",
    "Categories",
    "Collections",
    "Attributes",
    "ProductTypes",
    "Cart",
    "Orders",
    "OrderQueues",
    "Coupons",
    "Shipping",
    "Inventory",
    "Capacity",
    "Popups",
    "ConsoleSummary",
  ],
  endpoints: () => ({}),
});

export { unwrap };
export { apiMessage } from "./notices";

/**
 * The payload plus the API's `message`, for an endpoint that builds its own
 * success notice (`notify: "errors"`), such as one offering Undo.
 */
export const withMessage =
  <T extends object>() =>
  (r: unknown): T & { message: string | null } => ({
    ...(unwrap(r) as T),
    message: messageOf(r),
  });

export const apiStatus = (error: unknown): number | undefined => {
  const s = (error as FetchBaseQueryError | undefined)?.status;
  return typeof s === "number" ? s : undefined;
};
