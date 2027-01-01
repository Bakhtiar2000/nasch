"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  BLOCK_KINDS,
  blockFromOrderSchema,
  blockPhoneSchema,
  kindLabel,
  type BlockKind,
} from "@/lib/admin/blocklist";
import { apiMessage } from "@/lib/store/base-api";
import {
  useBlockFromOrderMutation,
  useBlockPhoneMutation,
  useBlocklistQuery,
  useUnblockMutation,
  type AdminOrder,
} from "@/lib/store/ops-api";
import { Loading } from "@/components/ui/loading";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeZone: "Asia/Dhaka",
  });

/**
 * Contacts that may not place a cash-on-delivery order (M-59, D-92):
 * known prank callers and serial refusers. They can still pay online; the
 * shopper is only asked to call.
 */
export function BlocklistDesk({ mayManage }: { mayManage: boolean }) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const { data, isLoading, isError, error } = useBlocklistQuery({
    page,
    searchTerm,
  });
  const [unblock, unblockState] = useUnblockMutation();
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/admin/orders" className="text-sm underline">
          ← Orders
        </Link>
        <h1 className="font-display text-3xl font-semibold">
          Blocked contacts
        </h1>
        <p className="max-w-2xl text-sm text-cocoa/70">
          A blocked phone number, delivery address or browser cannot place a
          cash-on-delivery order; the shopper is asked to call instead and is
          not told why. Block from an order&apos;s page, or add a reported
          number here.
        </p>
      </div>
      {mayManage ? <AddPhone /> : null}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearchTerm(q.trim());
          setPage(1);
        }}
      >
        <Input
          aria-label="Search the blocklist"
          placeholder="Phone, address or reason"
          className="w-72"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load the blocklist")}
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {data && data.data.length === 0 ? (
        <p className="text-cocoa/70">Nobody is blocked.</p>
      ) : null}
      {data && data.data.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Blocked contacts</caption>
            <thead>
              <tr className="border-b border-biscuit text-left">
                <th scope="col" className="py-2">
                  What
                </th>
                <th scope="col">Why</th>
                <th scope="col">Since</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((b) => (
                <tr key={b.id} className="border-b border-biscuit/60 align-top">
                  <td className="py-2 pe-3">
                    <Badge>{kindLabel(b.kind)}</Badge>
                    <span className="mt-1 block">{b.label}</span>
                    {b.orderId ? (
                      <Link
                        className="text-xs underline"
                        href={`/admin/orders/${b.orderId}`}
                      >
                        From this order
                      </Link>
                    ) : null}
                  </td>
                  <td className="pe-3">{b.reason}</td>
                  <td className="whitespace-nowrap pe-3">
                    {when(b.createdAt)}
                  </td>
                  <td className="text-end">
                    {mayManage ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={unblockState.isLoading}
                        onClick={async () => {
                          setProblem(null);
                          try {
                            await unblock(b.id).unwrap();
                          } catch {
                            // The notice says why (D-110).
                          }
                        }}
                      >
                        Unblock
                      </Button>
                    ) : null}
                  </td>
                </tr>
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
    </div>
  );
}

function AddPhone() {
  const [block, state] = useBlockPhoneMutation();
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-lg border border-biscuit bg-ivory p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const parsed = blockPhoneSchema.safeParse({ phone, reason });
        if (!parsed.success) {
          setProblem(parsed.error.issues[0]?.message ?? "Check the form");
          return;
        }
        setProblem(null);
        try {
          await block(parsed.data).unwrap();
          setPhone("");
          setReason("");
        } catch {
          // The notice says why (D-110).
        }
      }}
    >
      <Field id="block-phone" label="Phone number">
        <Input
          id="block-phone"
          inputMode="tel"
          className="w-48"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </Field>
      <Field id="block-reason" label="Why">
        <Input
          id="block-reason"
          className="w-80"
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={state.isLoading}>
        Block number
      </Button>
      {problem ? (
        <p role="alert" className="w-full text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
    </form>
  );
}

/** The order page's panel: what is blocked already, and blocking more. */
export function OrderBlockPanel({
  order,
  mayManage,
}: {
  order: AdminOrder;
  mayManage: boolean;
}) {
  const blocked = new Set(order.blocked?.map((b) => b.kind) ?? []);
  const open = BLOCK_KINDS.filter((k) => !blocked.has(k.kind));
  const [kinds, setKinds] = useState<BlockKind[]>([]);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [block, state] = useBlockFromOrderMutation();

  if (!mayManage && blocked.size === 0) return null;
  return (
    <section
      aria-labelledby="block"
      className="space-y-3 rounded-lg border border-biscuit bg-ivory p-5 text-sm"
    >
      <h2 id="block" className="font-medium">
        Blocklist
      </h2>
      {blocked.size ? (
        <p className="flex flex-wrap items-center gap-2">
          {[...blocked].map((k) => (
            <Badge key={k} tone="bad">
              {kindLabel(k)} blocked
            </Badge>
          ))}
          <Link href="/admin/blocklist" className="underline">
            Manage
          </Link>
        </p>
      ) : null}
      {mayManage && open.length ? (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const parsed = blockFromOrderSchema.safeParse({ kinds, reason });
            if (!parsed.success) {
              setProblem(parsed.error.issues[0]?.message ?? "Check the form");
              return;
            }
            setProblem(null);
            try {
              await block({ id: order.id, ...parsed.data }).unwrap();
              setKinds([]);
              setReason("");
            } catch {
              // The notice says why (D-110).
            }
          }}
        >
          <fieldset className="space-y-1">
            <legend className="mb-1">
              Stop cash-on-delivery orders from this order&apos;s:
            </legend>
            {open.map((k) => (
              <label key={k.kind} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={kinds.includes(k.kind)}
                  onChange={(e) =>
                    setKinds((ks) =>
                      e.target.checked
                        ? [...ks, k.kind]
                        : ks.filter((x) => x !== k.kind),
                    )
                  }
                />
                {k.label}
              </label>
            ))}
          </fieldset>
          <Field id="block-order-reason" label="Why">
            <Input
              id="block-order-reason"
              maxLength={300}
              placeholder="Refused two parcels at the door"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          {problem ? (
            <p role="alert" className="text-burgundy">
              {problem}
            </p>
          ) : null}
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={state.isLoading}
          >
            Block
          </Button>
        </form>
      ) : null}
    </section>
  );
}
