"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  SEGMENTS,
  SEGMENT_INFO,
  SORTS,
  tagSchema,
  type CustomerSort,
  type Segment,
} from "@/lib/admin/customers";
import { formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { shownByNotice } from "@/lib/store/notices";
import {
  useCreateCustomerTagMutation,
  useCustomerQuery,
  useCustomerTagsQuery,
  useCustomersQuery,
  useDeleteCustomerTagMutation,
  useExportCustomersMutation,
  useSetCustomerTagMutation,
  type CustomerDetail,
  type CustomerRow,
} from "@/lib/store/customer-api";
import { useAppSelector } from "@/lib/store/hooks";
import { Loading } from "@/components/ui/loading";
import { SortHeader } from "@/components/ui/sort-header";
import { pageOf } from "@/lib/admin/order-filters";
import { useDebouncedCallback, useUrlState } from "@/lib/use-url-state";
import { confirmAction } from "@/lib/confirm";

const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        dateStyle: "medium",
        timeZone: "Asia/Dhaka",
      })
    : "—";
const local = (e164: string) => (e164.startsWith("+88") ? e164.slice(3) : e164);
const label = (s: string) =>
  s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());

/**
 * Registered customers with the segments their history puts them in (computed
 * by the API on every read, from the rules in Settings → Customer segments)
 * and the tags staff gave them. Segment, tag and search combine.
 */
const URL_DEFAULTS = {
  q: "",
  segment: "",
  tagId: "",
  sort: "joined",
  page: "1",
};

export function CustomersDesk() {
  const user = useAppSelector((s) => s.auth.user);
  // Filters, sort and page in the address (D-109); search waits for typing to stop.
  const [url, setUrl] = useUrlState(URL_DEFAULTS);
  const segment = (
    (SEGMENTS as readonly string[]).includes(url.segment) ? url.segment : ""
  ) as Segment | "";
  const tagId = url.tagId;
  const sort = (url.sort in SORTS ? url.sort : "joined") as CustomerSort;
  const q = url.q;
  const page = pageOf(url.page);
  const [search, setSearch] = useState(url.q);
  const typed = useDebouncedCallback((term: string) =>
    setUrl({ q: term.trim(), page: "1" }),
  );
  const setSegment = (v: Segment | "") => setUrl({ segment: v });
  const setTagId = (v: string) => setUrl({ tagId: v });
  const setSort = (v: CustomerSort) => setUrl({ sort: v });
  const setPage = (n: number) => setUrl({ page: String(n) });
  const [open, setOpen] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const tags = useCustomerTagsQuery();
  const { data, isLoading, isError, error } = useCustomersQuery({
    page,
    q,
    segment,
    tagId,
    sort,
  });
  const [exportCsv, ex] = useExportCustomersMutation();
  const reset = () => {
    setUrl({ page: "1" });
    setOpen(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Customers</h1>
        {can(user, "customers.export") ? (
          <Button
            type="button"
            variant="outline"
            disabled={ex.isLoading}
            onClick={() => {
              setProblem(null);
              void exportCsv({ q, segment, tagId, sort })
                .unwrap()
                .then((csv) => {
                  const url = URL.createObjectURL(
                    new Blob([csv], { type: "text/csv;charset=utf-8" }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "nasch-customers.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                })
                .catch((e) => setProblem(apiMessage(e, "Could not export")));
            }}
          >
            Export this list (CSV)
          </Button>
        ) : null}
      </div>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}

      <div
        role="group"
        aria-label="Segments"
        className="flex flex-wrap gap-2 text-sm"
      >
        <SegmentChip
          on={segment === ""}
          onClick={() => {
            setSegment("");
            reset();
          }}
        >
          All {data ? `(${data.counts.all ?? 0})` : ""}
        </SegmentChip>
        {SEGMENTS.map((s) => (
          <SegmentChip
            key={s}
            on={segment === s}
            title={SEGMENT_INFO[s].hint}
            onClick={() => {
              setSegment(s);
              reset();
            }}
          >
            {SEGMENT_INFO[s].label} {data ? `(${data.counts[s] ?? 0})` : ""}
          </SegmentChip>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Input
          aria-label="Search by name, email or phone"
          placeholder="Name, email or phone"
          className="w-72"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            typed(e.target.value);
            setOpen(null);
          }}
        />
        <Select
          aria-label="Tag"
          className="w-48"
          value={tagId}
          onChange={(e) => {
            setTagId(e.target.value);
            reset();
          }}
        >
          <option value="">Any tag</option>
          {tags.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.customers})
            </option>
          ))}
        </Select>
        <Select
          aria-label="Sort"
          className="w-48"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as CustomerSort);
            reset();
          }}
        >
          {Object.entries(SORTS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load customers")}
        </p>
      ) : null}
      {data && data.rows.length === 0 ? (
        <p className="text-cocoa/70">No customers match.</p>
      ) : null}
      {data && data.rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-biscuit text-cocoa/70">
              <tr>
                <th className="py-2">Customer</th>
                {(
                  [
                    ["joined", "Joined", "start"],
                    ["orders", "Orders", "end"],
                    ["lastOrder", "Last order", "start"],
                    ["spent", "Spent", "end"],
                  ] as const
                ).map(([k, text, align]) => (
                  <SortHeader
                    key={k}
                    label={text}
                    align={align}
                    className={align === "end" ? "text-end" : undefined}
                    dir={sort === k ? "descending" : undefined}
                    onSort={() => {
                      setSort(k);
                      reset();
                    }}
                  />
                ))}
                <th>Segments and tags</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((c) => (
                <Row
                  key={c.id}
                  customer={c}
                  open={open === c.id}
                  toggle={() => setOpen(open === c.id ? null : c.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {data && data.meta.totalPages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {data.meta.totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= data.meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      ) : null}

      {can(user, "customers.manage") ? <TagManager /> : null}
    </div>
  );
}

function SegmentChip({
  on,
  children,
  ...props
}: React.ComponentProps<"button"> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={
        on
          ? "rounded-full border border-cocoa bg-cocoa px-3 py-1 text-cream"
          : "rounded-full border border-biscuit px-3 py-1 hover:bg-ivory"
      }
      {...props}
    >
      {children}
    </button>
  );
}

function Row({
  customer: c,
  open,
  toggle,
}: {
  customer: CustomerRow;
  open: boolean;
  toggle: () => void;
}) {
  return (
    <>
      <tr className="border-b border-biscuit/60 align-top">
        <td className="py-2">
          <span className="font-medium">{c.fullName}</span>
          {c.status !== "ACTIVE" ? (
            <span className="ms-2 text-burgundy">{label(c.status)}</span>
          ) : null}
          <br />
          <span className="text-cocoa/70">
            {[c.phone ? local(c.phone) : null, c.email]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </td>
        <td>{day(c.joinedAt)}</td>
        <td className="text-end">{c.orders}</td>
        <td>{day(c.lastOrderAt)}</td>
        <td className="text-end">{formatMoney(c.spent)}</td>
        <td>
          <span className="flex flex-wrap gap-1">
            {c.segments.map((s) => (
              <Badge key={s}>{SEGMENT_INFO[s].label}</Badge>
            ))}
            {c.tags.map((t) => (
              <span
                key={t.id}
                className="rounded-full border border-biscuit px-2 text-xs"
              >
                #{t.name}
              </span>
            ))}
          </span>
        </td>
        <td className="text-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={open}
            onClick={toggle}
          >
            {open ? "Close" : "Open"}
          </Button>
        </td>
      </tr>
      {open ? (
        <tr>
          <td colSpan={7} className="bg-ivory p-4">
            <CustomerPanel id={c.id} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function CustomerPanel({ id }: { id: string }) {
  const { data, isLoading, isError, error } = useCustomerQuery(id);
  if (isLoading) return <Loading />;
  if (isError || !data)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Could not load the customer")}
      </p>
    );
  return <CustomerView customer={data} />;
}

function CustomerView({ customer: c }: { customer: CustomerDetail }) {
  const user = useAppSelector((s) => s.auth.user);
  const consent = (granted: boolean | undefined, verified?: boolean) =>
    granted ? "agreed" : verified === false ? "not verified" : "no";

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3 text-sm">
        <p>
          {c.phone ? (
            <a className="underline" href={`tel:${c.phone}`}>
              {local(c.phone)}
            </a>
          ) : null}
          {c.phone && c.email ? " · " : null}
          {c.email ? (
            <a className="underline" href={`mailto:${c.email}`}>
              {c.email}
            </a>
          ) : null}
        </p>
        <dl className="grid grid-cols-3 gap-1">
          <dt className="text-cocoa/70">Last seen</dt>
          <dd className="col-span-2">{day(c.lastActiveAt)}</dd>
          <dt className="text-cocoa/70">Saved</dt>
          <dd className="col-span-2">
            {c.addresses} addresses · {c.wishlist} wishlist · {c.reviews}{" "}
            reviews
          </dd>
          <dt className="text-cocoa/70">Email offers</dt>
          <dd className="col-span-2">
            {c.marketing.email
              ? consent(c.marketing.email.granted, c.marketing.email.verified)
              : "no email"}
          </dd>
          <dt className="text-cocoa/70">SMS offers</dt>
          <dd className="col-span-2">
            {c.marketing.sms
              ? consent(c.marketing.sms.granted, c.marketing.sms.verified)
              : "no phone"}
          </dd>
        </dl>
        <TagEditor
          customerId={c.id}
          tags={c.tags}
          canEdit={can(user, "customers.manage")}
        />
      </div>
      <div className="text-sm">
        <h3 className="mb-2 font-semibold">Recent orders</h3>
        {c.recentOrders.length === 0 ? (
          <p className="text-cocoa/70">No orders yet.</p>
        ) : (
          <ul className="space-y-1">
            {c.recentOrders.map((o) => (
              <li key={o.id} className="flex flex-wrap justify-between gap-2">
                {can(user, "orders.view") ? (
                  <Link className="underline" href={`/admin/orders/${o.id}`}>
                    {o.orderNumber}
                  </Link>
                ) : (
                  <span>{o.orderNumber}</span>
                )}
                <span className="text-cocoa/70">{day(o.placedAt)}</span>
                <span>{label(o.status)}</span>
                <span>{formatMoney(o.total)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function TagEditor({
  customerId,
  tags,
  canEdit,
}: {
  customerId: string;
  tags: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const all = useCustomerTagsQuery(undefined, { skip: !canEdit });
  const [set, state] = useSetCustomerTagMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const toggle = (tagId: string, on: boolean) => {
    setProblem(null);
    set({ customerId, tagId, on }).unwrap().catch(shownByNotice);
  };
  const unused = (all.data ?? []).filter(
    (t) => !tags.some((x) => x.id === t.id),
  );

  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-2">
        <span className="text-cocoa/70">Tags</span>
        {tags.length === 0 ? <span>none</span> : null}
        {tags.map((t) => (
          <span
            key={t.id}
            className="inline-flex items-center gap-1 rounded-full border border-biscuit px-2"
          >
            #{t.name}
            {canEdit ? (
              <button
                type="button"
                aria-label={`Remove tag ${t.name}`}
                disabled={state.isLoading}
                onClick={() => toggle(t.id, false)}
                className="text-cocoa/70 hover:text-burgundy"
              >
                ×
              </button>
            ) : null}
          </span>
        ))}
      </p>
      {canEdit && unused.length > 0 ? (
        <Select
          aria-label="Add a tag"
          className="w-56"
          value=""
          disabled={state.isLoading}
          onChange={(e) => e.target.value && toggle(e.target.value, true)}
        >
          <option value="">Add a tag…</option>
          {unused.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      ) : null}
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

function TagManager() {
  const tags = useCustomerTagsQuery();
  const [create, creating] = useCreateCustomerTagMutation();
  const [remove, removing] = useDeleteCustomerTagMutation();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    const parsed = tagSchema.safeParse({ name });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check the name");
      return;
    }
    try {
      await create(parsed.data.name).unwrap();
      setName("");
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <section aria-labelledby="tags-heading" className="space-y-3">
      <h2 id="tags-heading" className="font-display text-xl font-semibold">
        Tags
      </h2>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <Input
          aria-label="New tag name"
          placeholder="e.g. Corporate"
          maxLength={40}
          className="w-56"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" disabled={creating.isLoading}>
          Create tag
        </Button>
      </form>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {tags.data && tags.data.length > 0 ? (
        <ul className="flex flex-wrap gap-2 text-sm">
          {tags.data.map((t) => (
            <li
              key={t.id}
              className="inline-flex items-center gap-2 rounded-full border border-biscuit px-3 py-1"
            >
              #{t.name}
              <span className="text-cocoa/70">{t.customers}</span>
              <button
                type="button"
                aria-label={`Delete tag ${t.name}`}
                disabled={removing.isLoading}
                className="text-cocoa/70 hover:text-burgundy"
                onClick={async () => {
                  if (
                    t.customers === 0 ||
                    (await confirmAction({
                      title: `Delete the tag #${t.name}?`,
                      body: `It comes off ${t.customers} ${t.customers === 1 ? "customer" : "customers"}. The customers themselves are not changed.`,
                      confirmLabel: "Delete tag",
                      tone: "danger",
                    }))
                  )
                    void remove(t.id).unwrap().catch(shownByNotice);
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-cocoa/70">No tags yet.</p>
      )}
    </section>
  );
}
