"use client";

import { Fragment, useDeferredValue, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { shownByNotice } from "@/lib/store/notices";
import { useAppSelector } from "@/lib/store/hooks";
import { useInventoryQuery, type StockRow } from "@/lib/store/ops-api";
import {
  useLotsQuery,
  useOpenStockTakeMutation,
  usePurchaseQuery,
  usePurchasesQuery,
  useReceivePurchaseMutation,
  useRecordCountsMutation,
  useSaveSupplierMutation,
  useStockTakeActionMutation,
  useStockTakeQuery,
  useStockTakesQuery,
  useSuppliersQuery,
  useWriteOffMutation,
  type PurchaseLine,
} from "@/lib/store/stock-api";
import { Loading } from "@/components/ui/loading";

const Err = ({ m }: { m: string | null }) =>
  m ? (
    <p role="alert" className="text-sm text-burgundy">
      {m}
    </p>
  ) : null;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });
const card = "space-y-4 rounded-lg border border-biscuit bg-ivory p-5";
const orNull = (v: string) => (v.trim() ? v.trim() : null);

/** Find a stocked variant by SKU or name. */
function VariantPicker({ onPick }: { onPick: (row: StockRow) => void }) {
  const [q, setQ] = useState("");
  const term = useDeferredValue(q).trim();
  const { data } = useInventoryQuery(
    { low: false, q: term },
    { skip: term.length < 2 },
  );
  return (
    <div className="space-y-2">
      <Input
        type="search"
        aria-label="Find an item by SKU or name"
        placeholder="Find an item by SKU or name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {term.length >= 2 && data ? (
        <ul className="max-h-48 overflow-y-auto rounded border border-biscuit bg-white text-sm">
          {data.slice(0, 20).map((r) => (
            <li key={r.variantId}>
              <button
                type="button"
                className="w-full px-3 py-2 text-start hover:bg-cream"
                onClick={() => {
                  onPick(r);
                  setQ("");
                }}
              >
                {r.name} · {r.sku}{" "}
                <span className="text-cocoa/70">({r.stock} in stock)</span>
              </button>
            </li>
          ))}
          {data.length === 0 ? (
            <li className="px-3 py-2 text-cocoa/70">
              No stocked item matches.
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

// ---- Suppliers & purchases -------------------------------------------------

const BLANK_SUPPLIER = {
  name: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
  isActive: true,
};
type SupplierDraft = typeof BLANK_SUPPLIER & { id?: string };

function Suppliers() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "inventory.manage");
  const { data, isLoading, isError, error } = useSuppliersQuery();
  const [save, state] = useSaveSupplierMutation();
  const [edit, setEdit] = useState<SupplierDraft | null>(null);
  const fields = ["name", "phone", "email", "address"] as const;
  return (
    <section className={card} aria-labelledby="sup">
      <div className="flex items-center justify-between">
        <h2 id="sup" className="font-medium">
          Suppliers
        </h2>
        {may ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setEdit(BLANK_SUPPLIER)}
          >
            Add supplier
          </Button>
        ) : null}
      </div>
      {edit ? (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save({
              id: edit.id,
              body: {
                name: edit.name.trim(),
                phone: orNull(edit.phone),
                email: orNull(edit.email),
                address: orNull(edit.address),
                notes: orNull(edit.notes),
                isActive: edit.isActive,
              },
            })
              .unwrap()
              .then(() => setEdit(null))
              .catch(shownByNotice);
          }}
        >
          {fields.map((k) => (
            <Field
              key={k}
              id={`sup-${k}`}
              label={k[0].toUpperCase() + k.slice(1)}
            >
              <Input
                id={`sup-${k}`}
                value={edit[k]}
                onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
              />
            </Field>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={edit.isActive}
              onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })}
            />
            Active
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" size="sm" disabled={state.isLoading}>
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEdit(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
      {isLoading ? <Loading rows={2} /> : null}
      {isError ? (
        <p role="alert" className="text-sm text-burgundy">
          {apiMessage(error, "Could not load suppliers")}
        </p>
      ) : null}
      <ul className="divide-y divide-biscuit text-sm">
        {(data ?? []).map((s) => (
          <li key={s.id} className="flex items-center justify-between py-2">
            <span>
              {s.name}
              {s.phone ? (
                <span className="text-cocoa/70"> · {s.phone}</span>
              ) : null}
              {!s.isActive ? (
                <span className="text-cocoa/70"> (inactive)</span>
              ) : null}
            </span>
            {may ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setEdit({
                    id: s.id,
                    name: s.name,
                    phone: s.phone ?? "",
                    email: s.email ?? "",
                    address: s.address ?? "",
                    notes: s.notes ?? "",
                    isActive: s.isActive,
                  })
                }
              >
                Edit
              </Button>
            ) : null}
          </li>
        ))}
        {data && data.length === 0 ? (
          <li className="py-2 text-cocoa/70">No suppliers yet.</li>
        ) : null}
      </ul>
    </section>
  );
}

type Draft = PurchaseLine & { sku: string; name: string; key: string };

function ReceiveForm() {
  const { data: suppliers } = useSuppliersQuery();
  const [receive, state] = useReceivePurchaseMutation();
  const [supplierId, setSupplierId] = useState("");
  const [invoiceNumber, setInvoice] = useState("");
  const [lines, setLines] = useState<Draft[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const patch = (key: string, p: Partial<Draft>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const total = lines.reduce(
    (n, l) => n + (Number(l.unitCost) || 0) * l.quantity,
    0,
  );

  const submit = () => {
    setDone(null);
    void receive({
      supplierId,
      ...(invoiceNumber.trim() ? { invoiceNumber: invoiceNumber.trim() } : {}),
      items: lines.map((l) => ({
        variantId: l.variantId,
        quantity: l.quantity,
        unitCost: l.unitCost.trim(),
        ...(l.batchNumber?.trim() ? { batchNumber: l.batchNumber.trim() } : {}),
        ...(l.manufacturedOn ? { manufacturedOn: l.manufacturedOn } : {}),
        ...(l.expiresOn ? { expiresOn: l.expiresOn } : {}),
      })),
    })
      .unwrap()
      .then((p) => {
        setDone(`Received as ${p.reference}`);
        setLines([]);
        setInvoice("");
      })
      .catch(shownByNotice);
  };

  return (
    <section className={card} aria-labelledby="rcv">
      <h2 id="rcv" className="font-medium">
        Receive a delivery
      </h2>
      <p className="text-sm text-cocoa/70">
        Adds the units to stock, opens a lot for items tracked by lot (expiry
        required), and moves each item&apos;s cost to the running average.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="rcv-sup" label="Supplier">
          <Select
            id="rcv-sup"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
          >
            <option value="">Choose…</option>
            {(suppliers ?? [])
              .filter((s) => s.isActive)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field id="rcv-inv" label="Supplier invoice number (optional)">
          <Input
            id="rcv-inv"
            value={invoiceNumber}
            onChange={(e) => setInvoice(e.target.value)}
          />
        </Field>
      </div>
      <VariantPicker
        onPick={(r) =>
          setLines((ls) => [
            ...ls,
            {
              key: `${r.variantId}-${ls.length}`,
              variantId: r.variantId,
              sku: r.sku,
              name: r.name,
              quantity: 1,
              unitCost: "",
            },
          ])
        }
      />
      {lines.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-cocoa/70">
              <tr>
                <th className="py-1">Item</th>
                <th>Qty</th>
                <th>Unit cost ৳</th>
                <th>Lot no.</th>
                <th>Made</th>
                <th>Expires</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key} className="align-top">
                  <td className="py-1 pe-2">
                    {l.name}
                    <span className="block text-cocoa/70">{l.sku}</span>
                  </td>
                  <td>
                    <Input
                      aria-label={`Quantity of ${l.sku}`}
                      inputMode="numeric"
                      className="w-20"
                      value={String(l.quantity)}
                      onChange={(e) =>
                        patch(l.key, { quantity: Number(e.target.value) || 0 })
                      }
                    />
                  </td>
                  <td>
                    <Input
                      aria-label={`Unit cost of ${l.sku}`}
                      inputMode="decimal"
                      className="w-24"
                      value={l.unitCost}
                      onChange={(e) =>
                        patch(l.key, { unitCost: e.target.value })
                      }
                    />
                  </td>
                  <td>
                    <Input
                      aria-label={`Lot number of ${l.sku}`}
                      className="w-24"
                      value={l.batchNumber ?? ""}
                      onChange={(e) =>
                        patch(l.key, { batchNumber: e.target.value })
                      }
                    />
                  </td>
                  <td>
                    <Input
                      type="date"
                      aria-label={`Manufactured on, ${l.sku}`}
                      value={l.manufacturedOn ?? ""}
                      onChange={(e) =>
                        patch(l.key, { manufacturedOn: e.target.value })
                      }
                    />
                  </td>
                  <td>
                    <Input
                      type="date"
                      aria-label={`Expires on, ${l.sku}`}
                      value={l.expiresOn ?? ""}
                      onChange={(e) =>
                        patch(l.key, { expiresOn: e.target.value })
                      }
                    />
                  </td>
                  <td>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setLines((ls) => ls.filter((x) => x.key !== l.key))
                      }
                    >
                      Remove
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={state.isLoading || !supplierId || lines.length === 0}
          onClick={submit}
        >
          Receive
        </Button>
        {lines.length ? (
          <span className="text-sm">Total {formatMoney(total.toFixed(2))}</span>
        ) : null}
        {done ? (
          <span role="status" className="text-sm">
            {done}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function PurchaseLines({ id }: { id: string }) {
  const { data } = usePurchaseQuery(id);
  if (!data) return <Loading />;
  return (
    <ul className="space-y-1 text-sm">
      {data.items.map((i) => (
        <li key={i.id}>
          {i.name} · {i.sku} × {i.quantity} at {formatMoney(i.unitCost)}
          {i.batch?.expiresOn
            ? ` · lot ${i.batch.batchNumber ?? "—"}, expires ${i.batch.expiresOn.slice(0, 10)}`
            : ""}
        </li>
      ))}
    </ul>
  );
}

export function PurchasesScreen() {
  const user = useAppSelector((s) => s.auth.user);
  const mayCosts = can(user, "inventory.manage") && can(user, "products.costs");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const { data, isError, error } = usePurchasesQuery(page, {
    skip: !mayCosts,
  });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">
        Suppliers &amp; purchases
      </h1>
      <Suppliers />
      {mayCosts ? (
        <>
          <ReceiveForm />
          <section className={card} aria-labelledby="hist">
            <h2 id="hist" className="font-medium">
              Received deliveries
            </h2>
            {isError ? (
              <Err m={apiMessage(error, "Could not load purchases")} />
            ) : null}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-cocoa/70">
                  <tr>
                    <th className="py-1">Reference</th>
                    <th>Supplier</th>
                    <th>Received</th>
                    <th>Lines</th>
                    <th className="text-end">Cost</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(data?.data ?? []).map((p) => (
                    <Fragment key={p.id}>
                      <tr className="border-t border-biscuit/60">
                        <td className="py-1">
                          {p.reference}
                          {p.invoiceNumber ? (
                            <span className="text-cocoa/70">
                              {" "}
                              ({p.invoiceNumber})
                            </span>
                          ) : null}
                        </td>
                        <td>{p.supplier.name}</td>
                        <td>{when(p.receivedAt)}</td>
                        <td>{p._count.items}</td>
                        <td className="text-end">{formatMoney(p.totalCost)}</td>
                        <td className="text-end">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-expanded={open === p.id}
                            onClick={() => setOpen(open === p.id ? null : p.id)}
                          >
                            {open === p.id ? "Hide" : "Lines"}
                          </Button>
                        </td>
                      </tr>
                      {open === p.id ? (
                        <tr>
                          <td colSpan={6} className="pb-3">
                            <PurchaseLines id={p.id} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {data && data.data.length === 0 ? (
              <p className="text-sm text-cocoa/70">Nothing received yet.</p>
            ) : null}
            {data && data.meta.totalPages > 1 ? (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.meta.totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </section>
        </>
      ) : (
        <p className="text-sm text-cocoa/70">
          Receiving deliveries shows what the shop paid, so it needs the “See
          cost prices” permission as well as inventory management.
        </p>
      )}
    </div>
  );
}

// ---- Lots & expiry ---------------------------------------------------------

type WriteOffDraft = {
  id: string;
  quantity: string;
  type: "EXPIRY" | "DAMAGE";
  reason: string;
};

export function LotsScreen() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "inventory.adjust");
  const [within, setWithin] = useState("14");
  const { data, isLoading, isError, error } = useLotsQuery(
    within === "all" ? {} : { expiringWithinDays: Number(within) },
  );
  const [writeOff, state] = useWriteOffMutation();
  const [edit, setEdit] = useState<WriteOffDraft | null>(null);

  const submit = (d: WriteOffDraft) => {
    void writeOff({
      id: d.id,
      quantity: Number(d.quantity),
      type: d.type,
      reason: d.reason,
    })
      .unwrap()
      .then(() => setEdit(null))
      .catch(shownByNotice);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">
          Lots &amp; expiry
        </h1>
        <Select
          aria-label="Show"
          className="w-56"
          value={within}
          onChange={(e) => setWithin(e.target.value)}
        >
          <option value="0">Expired or expiring today</option>
          <option value="7">Expiring within 7 days</option>
          <option value="14">Expiring within 14 days</option>
          <option value="30">Expiring within 30 days</option>
          <option value="all">All lots with stock</option>
        </Select>
      </div>
      <p className="text-sm text-cocoa/70">
        Orders take the soonest-expiring lot first and never an expired one.
        Write expired lots off so the stock figure stays true.
      </p>
      {isLoading ? <Loading /> : null}
      {isError ? <Err m={apiMessage(error, "Could not load lots")} /> : null}
      {data && data.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-biscuit text-cocoa/70">
              <tr>
                <th className="py-2">Item</th>
                <th>Lot</th>
                <th>Expires</th>
                <th className="text-end">Left</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((l) => (
                <tr key={l.id} className="border-b border-biscuit/60 align-top">
                  <td className="py-2">
                    {l.name}
                    <span className="block text-cocoa/70">{l.sku}</span>
                  </td>
                  <td>{l.batchNumber ?? "—"}</td>
                  <td>
                    {l.expiresOn ?? "—"}{" "}
                    {l.expired ? (
                      <Badge>Expired</Badge>
                    ) : l.daysLeft !== null ? (
                      <span className="text-cocoa/70">({l.daysLeft} d)</span>
                    ) : null}
                  </td>
                  <td className="text-end">
                    {l.remaining} / {l.received}
                  </td>
                  <td className="text-end">
                    {may && edit?.id === l.id ? (
                      <form
                        className="flex flex-wrap justify-end gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          submit(edit);
                        }}
                      >
                        <Input
                          aria-label="Units"
                          inputMode="numeric"
                          className="w-16"
                          value={edit.quantity}
                          onChange={(e) =>
                            setEdit({ ...edit, quantity: e.target.value })
                          }
                        />
                        <Select
                          aria-label="Why"
                          className="w-28"
                          value={edit.type}
                          onChange={(e) =>
                            setEdit({
                              ...edit,
                              type: e.target.value as WriteOffDraft["type"],
                            })
                          }
                        >
                          <option value="EXPIRY">Expired</option>
                          <option value="DAMAGE">Damaged</option>
                        </Select>
                        <Input
                          aria-label="Note"
                          placeholder="What happened"
                          className="w-40"
                          value={edit.reason}
                          onChange={(e) =>
                            setEdit({ ...edit, reason: e.target.value })
                          }
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={state.isLoading}
                        >
                          Write off
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setEdit(null)}
                        >
                          Cancel
                        </Button>
                      </form>
                    ) : may ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setEdit({
                            id: l.id,
                            quantity: String(l.remaining),
                            type: l.expired ? "EXPIRY" : "DAMAGE",
                            reason: "",
                          })
                        }
                      >
                        Write off
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {data && data.length === 0 ? (
        <p className="text-cocoa/70">No lots in this range.</p>
      ) : null}
    </div>
  );
}

// ---- Stock takes -----------------------------------------------------------

function CountSheet({ id }: { id: string }) {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "inventory.adjust");
  const { data: t } = useStockTakeQuery(id);
  const [record, recState] = useRecordCountsMutation();
  const [act, actState] = useStockTakeActionMutation();
  const [counts, setCounts] = useState<Record<string, string>>({});
  if (!t) return <Loading />;
  const open = t.status === "OPEN" && may;
  const typed = Object.entries(counts).filter(([, v]) => v.trim() !== "");
  const valid = typed.every(([, v]) => /^\d+$/.test(v.trim()));

  const save = () => {
    void record({
      id,
      lines: typed.map(([variantId, v]) => ({ variantId, counted: Number(v) })),
    })
      .unwrap()
      .then(() => setCounts({}))
      .catch(shownByNotice);
  };
  const run = (action: "commit" | "cancel") => {
    void act({ id, action }).unwrap().catch(shownByNotice);
  };

  return (
    <section className={card} aria-labelledby="sheet">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sheet" className="font-medium">
          Count {t.note ? `“${t.note}”` : ""} · {when(t.createdAt)}
        </h2>
        <Badge>{t.status.toLowerCase()}</Badge>
      </div>
      <p className="text-sm text-cocoa/70">
        A saved count is compared with the stock figure at the moment you saved
        it. Committing applies every counted line or none: if anything sold
        since its count, count it again.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-cocoa/70">
            <tr>
              <th className="py-1">Item</th>
              <th className="text-end">System</th>
              <th className="text-end">Counted</th>
              <th className="text-end">Difference</th>
              {open ? <th className="text-end">New count</th> : null}
            </tr>
          </thead>
          <tbody>
            {t.lines.map((l) => (
              <tr key={l.id} className="border-t border-biscuit/60">
                <td className="py-1">
                  {l.name}
                  <span className="block text-cocoa/70">{l.sku}</span>
                </td>
                <td className="text-end">
                  {l.expected}
                  {t.status === "OPEN" &&
                  l.counted !== null &&
                  l.current !== l.expected ? (
                    <span className="block text-burgundy">now {l.current}</span>
                  ) : null}
                </td>
                <td className="text-end">{l.counted ?? "—"}</td>
                <td className="text-end">
                  {l.difference === null
                    ? ""
                    : l.difference > 0
                      ? `+${l.difference}`
                      : l.difference}
                </td>
                {open ? (
                  <td className="text-end">
                    <Input
                      aria-label={`Count of ${l.sku}`}
                      inputMode="numeric"
                      className="ms-auto w-20"
                      value={counts[l.variantId] ?? ""}
                      onChange={(e) =>
                        setCounts({ ...counts, [l.variantId]: e.target.value })
                      }
                    />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={recState.isLoading || typed.length === 0 || !valid}
            onClick={save}
          >
            Save counts
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              actState.isLoading || !t.lines.some((l) => l.counted !== null)
            }
            onClick={() => run("commit")}
          >
            Commit counted lines
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={actState.isLoading}
            onClick={() => run("cancel")}
          >
            Cancel count
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export function StockTakesScreen() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "inventory.adjust");
  const { data, isLoading, isError, error } = useStockTakesQuery();
  const [openTake, state] = useOpenStockTakeMutation();
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<StockRow[]>([]);
  const [current, setCurrent] = useState<string | null>(null);

  const start = (all: boolean) => {
    void openTake({
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(all ? {} : { variantIds: picked.map((p) => p.variantId) }),
    })
      .unwrap()
      .then((t) => {
        setCurrent(t.id);
        setPicked([]);
        setNote("");
      })
      .catch(shownByNotice);
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Stock takes</h1>
      {may ? (
        <section className={card} aria-labelledby="new">
          <h2 id="new" className="font-medium">
            Start a count
          </h2>
          <Input
            aria-label="Note"
            placeholder="Note, e.g. Shelf A"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <VariantPicker
            onPick={(r) =>
              setPicked((p) =>
                p.some((x) => x.variantId === r.variantId) ? p : [...p, r],
              )
            }
          />
          {picked.length ? (
            <p className="text-sm">
              {picked.map((p) => p.sku).join(", ")}{" "}
              <button
                type="button"
                className="underline"
                onClick={() => setPicked([])}
              >
                clear
              </button>
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={state.isLoading || picked.length === 0}
              onClick={() => start(false)}
            >
              Count the chosen items
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={state.isLoading}
              onClick={() => start(true)}
            >
              Count every stocked item
            </Button>
          </div>
        </section>
      ) : null}
      {isLoading ? <Loading rows={3} /> : null}
      {isError ? (
        <p role="alert" className="text-sm text-burgundy">
          {apiMessage(error, "Could not load stock takes")}
        </p>
      ) : null}
      <ul className="divide-y divide-biscuit text-sm">
        {(data ?? []).map((t) => (
          <li key={t.id} className="flex items-center justify-between py-2">
            <span>
              {when(t.createdAt)} {t.note ? `· ${t.note}` : ""} ·{" "}
              {t._count.lines} items <Badge>{t.status.toLowerCase()}</Badge>
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={current === t.id}
              onClick={() => setCurrent(current === t.id ? null : t.id)}
            >
              {current === t.id ? "Close" : "Open"}
            </Button>
          </li>
        ))}
        {data && data.length === 0 ? (
          <li className="py-2 text-cocoa/70">No counts yet.</li>
        ) : null}
      </ul>
      {current ? <CountSheet key={current} id={current} /> : null}
    </div>
  );
}
