import { z } from "zod";

/**
 * The console order list's filters and saved queues (M-23, D-59). The API
 * checks everything again (`order-queue.ts`); these give the form its
 * messages and build the list's query.
 */
export interface OrderFilter {
  status?: string;
  held?: boolean;
  /** At least this risk level (D-91). */
  risk?: string;
  searchTerm?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  districtId?: string;
  from?: string;
  to?: string;
  minTotal?: string;
  maxTotal?: string;
}

export const PAYMENT_STATUSES = [
  "UNPAID",
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
] as const;
export const PAYMENT_METHODS = ["COD", "SSLCOMMERZ", "BKASH", "NAGAD"] as const;

const KEYS = [
  "status",
  "risk",
  "searchTerm",
  "paymentStatus",
  "paymentMethod",
  "districtId",
  "from",
  "to",
  "minTotal",
  "maxTotal",
] as const;

/** No empty values, `held` only when true: two equal filters compare equal. */
export function cleanFilter(f: OrderFilter): OrderFilter {
  const out: OrderFilter = {};
  for (const k of KEYS) {
    const v = f[k]?.trim();
    if (v) out[k] = v;
  }
  if (f.held === true) out.held = true;
  return out;
}

export const isEmptyFilter = (f: OrderFilter) =>
  Object.keys(cleanFilter(f)).length === 0;

export const sameFilter = (a: OrderFilter, b: OrderFilter) => {
  const x = cleanFilter(a);
  const y = cleanFilter(b);
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  return [...keys].every(
    (k) => x[k as keyof OrderFilter] === y[k as keyof OrderFilter],
  );
};

/** The list request's query string (page first, then the filter). */
export function filterQuery(
  f: OrderFilter,
  page: number,
  pageSize = 20,
  sort: OrderSort = "newest",
) {
  const p = new URLSearchParams({
    pageNumber: String(page),
    pageSize: String(pageSize),
  });
  const c = cleanFilter(f);
  for (const k of KEYS) if (c[k]) p.set(k, c[k]);
  if (c.held) p.set("held", "true");
  if (sort !== "newest") p.set("sort", sort);
  return p.toString();
}

/** How the list can be ordered (the API's `ORDER_SORTS`). */
export const ORDER_SORTS = [
  "newest",
  "oldest",
  "totalHigh",
  "totalLow",
] as const;
export type OrderSort = (typeof ORDER_SORTS)[number];
export const asOrderSort = (v: string): OrderSort =>
  (ORDER_SORTS as readonly string[]).includes(v) ? (v as OrderSort) : "newest";

/**
 * The list's address parameters (D-109): every filter under its API name, so
 * a link such as `?status=PENDING` or `?held=true` opens that view.
 */
export const ORDER_URL_DEFAULTS = {
  status: "",
  held: "",
  risk: "",
  searchTerm: "",
  paymentStatus: "",
  paymentMethod: "",
  districtId: "",
  from: "",
  to: "",
  minTotal: "",
  maxTotal: "",
  sort: "newest",
  page: "1",
};
export type OrderUrlState = typeof ORDER_URL_DEFAULTS;

export function filterOfUrl(u: OrderUrlState): OrderFilter {
  const f: OrderFilter = {};
  for (const k of KEYS) if (u[k]) f[k] = u[k];
  if (u.held === "true") f.held = true;
  return cleanFilter(f);
}

/** The address values for a filter: every filter key set or cleared. */
export function urlOfFilter(f: OrderFilter): Partial<OrderUrlState> {
  const c = cleanFilter(f);
  const out: Partial<OrderUrlState> = { held: c.held ? "true" : "" };
  for (const k of KEYS) out[k] = c[k] ?? "";
  return out;
}

/** A page number from the address: a whole number, at least 1. */
export const pageOf = (v: string) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;
const cents = (s: string) => {
  const [w, f = ""] = s.split(".");
  return Number(w) * 100 + Number(f.padEnd(2, "0"));
};

const amount = (what: string) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === "" || AMOUNT.test(v),
      `${what}: taka, like 500 or 499.50`,
    );

/** The "more filters" form; empty fields mean "any". */
export const moreFiltersSchema = z
  .object({
    paymentStatus: z.string(),
    paymentMethod: z.string(),
    districtId: z.string(),
    from: z.string(),
    to: z.string(),
    minTotal: amount("Lowest total"),
    maxTotal: amount("Highest total"),
  })
  .superRefine((v, ctx) => {
    if (v.from && v.to && v.from > v.to)
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "The last day must not be before the first",
      });
    if (
      v.minTotal &&
      v.maxTotal &&
      AMOUNT.test(v.minTotal) &&
      AMOUNT.test(v.maxTotal) &&
      cents(v.minTotal) > cents(v.maxTotal)
    )
      ctx.addIssue({
        code: "custom",
        path: ["maxTotal"],
        message: "The highest total must not be below the lowest",
      });
  });
export type MoreFilters = z.infer<typeof moreFiltersSchema>;

/** How many of the "more filters" are set, for the toggle's label. */
export const moreCount = (f: OrderFilter) =>
  (
    [
      "paymentStatus",
      "paymentMethod",
      "districtId",
      "from",
      "to",
      "minTotal",
      "maxTotal",
    ] as const
  ).filter((k) => cleanFilter(f)[k]).length;
