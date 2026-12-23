import { z } from "zod";

/** Segment keys the API computes (src/main/customer/segment-rules.ts). */
export const SEGMENTS = [
  "new",
  "returning",
  "frequent",
  "high_value",
  "at_risk",
  "inactive",
  "abandoned_cart",
  "failed_delivery",
] as const;
export type Segment = (typeof SEGMENTS)[number];

export const SEGMENT_INFO: Record<Segment, { label: string; hint: string }> = {
  new: { label: "New", hint: "Account opened recently" },
  returning: { label: "Returning", hint: "Two or more orders" },
  frequent: { label: "Frequent", hint: "Many orders lately" },
  high_value: {
    label: "High value",
    hint: "Paid in, less refunds, above the line",
  },
  at_risk: { label: "At risk", hint: "Returning, but no order for a while" },
  inactive: { label: "Inactive", hint: "No order for a long time" },
  abandoned_cart: {
    label: "Left a basket",
    hint: "Items in basket, no order since",
  },
  failed_delivery: {
    label: "Failed delivery",
    hint: "A delivery came back undelivered",
  },
};

export const SORTS = {
  joined: "Newest accounts",
  spent: "Most spent",
  lastOrder: "Most recent order",
  orders: "Most orders",
} as const;
export type CustomerSort = keyof typeof SORTS;

export const tagSchema = z.object({
  name: z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, " "))
    .pipe(
      z.string().min(1, "Give the tag a name").max(40, "At most 40 characters"),
    ),
});

export interface CustomerFilter {
  page: number;
  q?: string;
  segment?: Segment | "";
  tagId?: string;
  sort?: CustomerSort;
}

/** Query string for the list and the export: empty filters are left out. */
export function customerParams(
  f: Omit<CustomerFilter, "page"> & { page?: number },
) {
  const p: Record<string, string | number> = {};
  if (f.page && f.page > 1) p.pageNumber = f.page;
  const q = f.q?.trim();
  if (q && q.length >= 2) p.q = q;
  if (f.segment) p.segment = f.segment;
  if (f.tagId) p.tagId = f.tagId;
  if (f.sort && f.sort !== "joined") p.sort = f.sort;
  return p;
}
