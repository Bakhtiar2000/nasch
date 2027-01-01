"use client";

import { useDeferredValue, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAdjustStockMutation,
  useCouponsQuery,
  useDeleteShippingRateMutation,
  useInventoryQuery,
  useSaveCouponMutation,
  useSaveShippingRateMutation,
  useShippingRatesQuery,
  type Coupon,
  type ShippingRate,
} from "@/lib/store/ops-api";
import { Loading } from "@/components/ui/loading";
import { useUrlState } from "@/lib/use-url-state";

const num = (s: string) => (s.trim() === "" ? null : Number(s));
const day = (iso: string | null) => (iso ? iso.slice(0, 16) : "");

// ---- Coupons ---------------------------------------------------------------

interface CDraft {
  id?: string;
  code: string;
  type: Coupon["type"];
  value: string;
  minSubtotal: string;
  maxDiscount: string;
  startsAt: string;
  endsAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  isActive: boolean;
}
const cBlank: CDraft = {
  code: "",
  type: "PERCENT",
  value: "10",
  minSubtotal: "",
  maxDiscount: "",
  startsAt: "",
  endsAt: "",
  usageLimit: "",
  perCustomerLimit: "1",
  isActive: true,
};

export function CouponManager() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "marketing.manage");
  const { data, isLoading, isError, error } = useCouponsQuery();
  const [save, { isLoading: saving }] = useSaveCouponMutation();
  const [d, setD] = useState<CDraft | null>(null);

  const submit = async () => {
    if (!d) return;
    try {
      await save({
        id: d.id,
        body: {
          code: d.code,
          type: d.type,
          value: d.type === "FREE_DELIVERY" ? 0 : Number(d.value),
          minSubtotal: num(d.minSubtotal),
          maxDiscount: num(d.maxDiscount),
          startsAt: d.startsAt ? new Date(d.startsAt).toISOString() : null,
          endsAt: d.endsAt ? new Date(d.endsAt).toISOString() : null,
          usageLimit: num(d.usageLimit),
          perCustomerLimit: num(d.perCustomerLimit),
          isActive: d.isActive,
        },
      }).unwrap();
      setD(null);
    } catch {
      // The notice says why (D-110).
    }
  };
  const edit = (c: Coupon) =>
    setD({
      id: c.id,
      code: c.code,
      type: c.type,
      value: String(Number(c.value)),
      minSubtotal: c.minSubtotal ?? "",
      maxDiscount: c.maxDiscount ?? "",
      startsAt: day(c.startsAt),
      endsAt: day(c.endsAt),
      usageLimit: c.usageLimit?.toString() ?? "",
      perCustomerLimit: c.perCustomerLimit?.toString() ?? "",
      isActive: c.isActive,
    });

  if (isLoading) return <Loading />;
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">Coupons</h1>
        {may ? (
          <Button
            onClick={() => {
              setD(cBlank);
            }}
          >
            New coupon
          </Button>
        ) : null}
      </div>
      {d ? (
        <form
          className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-5 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field id="cc" label="Code">
            <Input
              id="cc"
              value={d.code}
              onChange={(e) => setD({ ...d, code: e.target.value })}
              className="uppercase"
            />
          </Field>
          <Field id="ct" label="Type">
            <Select
              id="ct"
              value={d.type}
              onChange={(e) =>
                setD({ ...d, type: e.target.value as Coupon["type"] })
              }
            >
              <option value="PERCENT">Percentage off</option>
              <option value="FIXED">Fixed amount off</option>
              <option value="FREE_DELIVERY">Free delivery</option>
            </Select>
          </Field>
          {d.type !== "FREE_DELIVERY" ? (
            <Field
              id="cv"
              label={d.type === "PERCENT" ? "Percent" : "Amount (৳)"}
            >
              <Input
                id="cv"
                inputMode="decimal"
                value={d.value}
                onChange={(e) => setD({ ...d, value: e.target.value })}
              />
            </Field>
          ) : (
            <div />
          )}
          <Field id="cmin" label="Minimum order (৳)">
            <Input
              id="cmin"
              inputMode="decimal"
              value={d.minSubtotal}
              onChange={(e) => setD({ ...d, minSubtotal: e.target.value })}
            />
          </Field>
          <Field id="cmax" label="Maximum discount (৳)">
            <Input
              id="cmax"
              inputMode="decimal"
              value={d.maxDiscount}
              onChange={(e) => setD({ ...d, maxDiscount: e.target.value })}
            />
          </Field>
          <Field id="cul" label="Total uses allowed">
            <Input
              id="cul"
              inputMode="numeric"
              value={d.usageLimit}
              onChange={(e) => setD({ ...d, usageLimit: e.target.value })}
            />
          </Field>
          <Field
            id="cpc"
            label="Uses per customer"
            hint="The same account, phone, delivery address or browser counts as one customer."
          >
            <Input
              id="cpc"
              inputMode="numeric"
              value={d.perCustomerLimit}
              onChange={(e) => setD({ ...d, perCustomerLimit: e.target.value })}
            />
          </Field>
          <Field id="cs" label="Starts">
            <Input
              id="cs"
              type="datetime-local"
              value={d.startsAt}
              onChange={(e) => setD({ ...d, startsAt: e.target.value })}
            />
          </Field>
          <Field id="ce" label="Ends">
            <Input
              id="ce"
              type="datetime-local"
              value={d.endsAt}
              onChange={(e) => setD({ ...d, endsAt: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input
              type="checkbox"
              checked={d.isActive}
              onChange={(e) => setD({ ...d, isActive: e.target.checked })}
              className="size-4"
            />{" "}
            Switched on
          </label>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit" disabled={saving} loading={saving}>
              {"Save"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setD(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-biscuit text-cocoa/70">
            <tr>
              <th className="py-2">Code</th>
              <th>Offer</th>
              <th>Used</th>
              <th>State</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((c) => (
              <tr key={c.id} className="border-b border-biscuit/60">
                <td className="py-2 font-medium">{c.code}</td>
                <td>
                  {c.type === "PERCENT"
                    ? `${Number(c.value)}% off`
                    : c.type === "FIXED"
                      ? `৳${Number(c.value)} off`
                      : "Free delivery"}
                </td>
                <td>
                  {c.usedCount}
                  {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                </td>
                <td>
                  <Badge>{c.isActive ? "On" : "Off"}</Badge>
                </td>
                <td className="text-end">
                  {may ? (
                    <Button size="sm" variant="outline" onClick={() => edit(c)}>
                      Edit
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load coupons")}
        </p>
      ) : data?.length === 0 ? (
        <p className="text-cocoa/70">No coupons yet.</p>
      ) : null}
    </div>
  );
}

// ---- Delivery rates --------------------------------------------------------

export function ShippingManager() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "shipping.manage");
  const { data, isLoading, isError, error } = useShippingRatesQuery();
  const [save] = useSaveShippingRateMutation();
  const [del] = useDeleteShippingRateMutation();
  const [d, setD] = useState<{
    id?: string;
    fee: string;
    extraPerKg: string;
    free: string;
    isActive: boolean;
  } | null>(null);
  const base = data?.find((r) => r.scope === "DEFAULT");

  const startEdit = (r?: ShippingRate) =>
    setD({
      id: r?.id,
      fee: r ? String(Number(r.fee)) : "120",
      extraPerKg: r ? String(Number(r.extraPerKg)) : "0",
      free: r?.freeOverSubtotal ?? "",
      isActive: r?.isActive ?? true,
    });
  const submit = async () => {
    if (!d) return;
    try {
      await save({
        id: d.id,
        body: {
          scope: "DEFAULT",
          fee: Number(d.fee),
          extraPerKg: Number(d.extraPerKg || 0),
          freeOverSubtotal: num(d.free),
          isActive: d.isActive,
        },
      }).unwrap();
      setD(null);
    } catch {
      // The notice says why (D-110).
    }
  };

  if (isLoading) return <Loading />;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Delivery rates</h1>
      <p className="text-sm text-cocoa/80">
        Orders are charged the most specific rate for the delivery area: thana,
        then district, then division, then this default. Orders cannot be placed
        until a default rate exists.
      </p>
      {may && !d ? (
        <Button onClick={() => startEdit(base)}>
          {base ? "Edit default rate" : "Set default rate"}
        </Button>
      ) : null}
      {d ? (
        <form
          className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-5 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field id="sf" label="Delivery fee (৳)">
            <Input
              id="sf"
              inputMode="decimal"
              value={d.fee}
              onChange={(e) => setD({ ...d, fee: e.target.value })}
            />
          </Field>
          <Field
            id="se"
            label="Per extra kg (৳)"
            hint="Charged for each full kg beyond the first."
          >
            <Input
              id="se"
              inputMode="decimal"
              value={d.extraPerKg}
              onChange={(e) => setD({ ...d, extraPerKg: e.target.value })}
            />
          </Field>
          <Field
            id="sfr"
            label="Free delivery from (৳)"
            hint="Blank means never free."
          >
            <Input
              id="sfr"
              inputMode="decimal"
              value={d.free}
              onChange={(e) => setD({ ...d, free: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input
              type="checkbox"
              checked={d.isActive}
              onChange={(e) => setD({ ...d, isActive: e.target.checked })}
              className="size-4"
            />{" "}
            Switched on
          </label>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit">Save</Button>
            <Button type="button" variant="ghost" onClick={() => setD(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-biscuit text-cocoa/70">
            <tr>
              <th className="py-2">Scope</th>
              <th>Fee</th>
              <th>Per extra kg</th>
              <th>Free from</th>
              <th>State</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((r) => (
              <tr key={r.id} className="border-b border-biscuit/60">
                <td className="py-2">{r.scope.toLowerCase()}</td>
                <td>৳{Number(r.fee)}</td>
                <td>৳{Number(r.extraPerKg)}</td>
                <td>
                  {r.freeOverSubtotal ? `৳${Number(r.freeOverSubtotal)}` : "—"}
                </td>
                <td>{r.isActive ? "On" : "Off"}</td>
                <td className="text-end">
                  {may && r.scope !== "DEFAULT" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void del(r.id)}
                    >
                      Delete
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load delivery rates")}
        </p>
      ) : data?.length === 0 ? (
        <p className="text-cocoa/70">
          No delivery rates yet. Add a default rate before the shop takes
          orders.
        </p>
      ) : null}
      <p className="text-sm text-cocoa/70">
        Rates for a particular division, district or thana can be added through
        the API for now.
      </p>
    </div>
  );
}

// ---- Inventory -------------------------------------------------------------

const INVENTORY_URL = { low: "" };

export function InventoryScreen() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "inventory.adjust");
  // "Low stock only" is in the address (D-109): the console home links here.
  const [url, setUrl] = useUrlState(INVENTORY_URL);
  const low = url.low === "true";
  const setLow = (v: boolean) => setUrl({ low: v ? "true" : "" });
  const [q, setQ] = useState("");
  const search = useDeferredValue(q);
  const { data, isLoading, isError, error } = useInventoryQuery({
    low,
    q: search,
  });
  const [adjust] = useAdjustStockMutation();
  const [edit, setEdit] = useState<{
    id: string;
    expected: number;
    delta: string;
    reason: string;
  } | null>(null);

  const submit = async () => {
    if (!edit) return;
    try {
      await adjust({
        variantId: edit.id,
        expected: edit.expected,
        delta: Number(edit.delta),
        reason: edit.reason,
      }).unwrap();
      setEdit(null);
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">Inventory</h1>
        <Input
          type="search"
          aria-label="Search by SKU or name"
          placeholder="Search SKU or name"
          className="max-w-xs"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={low}
            onChange={(e) => setLow(e.target.checked)}
            className="size-4"
          />{" "}
          Low stock only
        </label>
      </div>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load inventory")}
        </p>
      ) : null}
      {edit ? (
        <form
          className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-5 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field
            id="ad"
            label={`Change (now ${edit.expected})`}
            hint="Positive adds, negative removes."
          >
            <Input
              id="ad"
              inputMode="numeric"
              value={edit.delta}
              onChange={(e) => setEdit({ ...edit, delta: e.target.value })}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field id="ar" label="Reason">
              <Input
                id="ar"
                value={edit.reason}
                onChange={(e) => setEdit({ ...edit, reason: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit">Save</Button>
            <Button type="button" variant="ghost" onClick={() => setEdit(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-biscuit text-cocoa/70">
            <tr>
              <th className="py-2">Product</th>
              <th>SKU</th>
              <th>Stock</th>
              <th>Alert at</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((r) => (
              <tr key={r.variantId} className="border-b border-biscuit/60">
                <td className="py-2">{r.name}</td>
                <td>{r.sku}</td>
                <td className={r.isLow ? "font-medium text-burgundy" : ""}>
                  {r.stock}
                  {r.isLow ? " · low" : ""}
                </td>
                <td>{r.lowStockThreshold}</td>
                <td className="text-end">
                  {may ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEdit({
                          id: r.variantId,
                          expected: r.stock,
                          delta: "",
                          reason: "",
                        })
                      }
                    >
                      Adjust
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
