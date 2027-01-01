"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { categoryName } from "@/lib/admin/category-options";
import { can } from "@/lib/permissions";
import {
  useAdminCategoriesQuery,
  useAdminProductsQuery,
  useProductTypesQuery,
} from "@/lib/store/admin-api";
import { shownByNotice } from "@/lib/store/notices";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAddBlackoutMutation,
  useBlackoutsQuery,
  useCapacityRulesQuery,
  useRemoveBlackoutMutation,
  useSaveCapacityRuleMutation,
  type CapacityRule,
} from "@/lib/store/ops-api";
import { Loading } from "@/components/ui/loading";

type Scope = CapacityRule["scope"];
interface Draft {
  id?: string;
  name: string;
  scope: Scope;
  target: string;
  dailyMax: string;
  isActive: boolean;
}
const blank: Draft = {
  name: "",
  scope: "PRODUCT_TYPE",
  target: "",
  dailyMax: "10",
  isActive: true,
};
const SCOPE_LABEL: Record<Scope, string> = {
  PRODUCT: "Product",
  PRODUCT_TYPE: "Product type",
  CATEGORY: "Category",
};

export function ProductionScreen() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "inventory.manage");
  const rules = useCapacityRulesQuery();
  const blackouts = useBlackoutsQuery();
  const types = useProductTypesQuery();
  const cats = useAdminCategoriesQuery();
  const products = useAdminProductsQuery({ page: 1, status: "ACTIVE" });
  const [save, { isLoading: saving }] = useSaveCapacityRuleMutation();
  const [addBlackout] = useAddBlackoutMutation();
  const [removeBlackout] = useRemoveBlackoutMutation();
  const [d, setD] = useState<Draft | null>(null);
  const [closed, setClosed] = useState({ date: "", reason: "" });

  const targets: Record<Scope, { id: string; label: string }[]> = {
    PRODUCT:
      products.data?.data.map((p) => ({ id: p.id, label: p.name })) ?? [],
    PRODUCT_TYPE: types.data?.map((t) => ({ id: t.id, label: t.name })) ?? [],
    CATEGORY:
      cats.data?.map((c) => ({ id: c.id, label: categoryName(c) })) ?? [],
  };
  const targetOf = (r: CapacityRule) =>
    r.productId ?? r.productTypeId ?? r.categoryId ?? "";
  const labelOf = (r: CapacityRule) =>
    targets[r.scope].find((x) => x.id === targetOf(r))?.label ?? "—";

  const submit = async () => {
    if (!d) return;
    const key =
      d.scope === "PRODUCT"
        ? "productId"
        : d.scope === "PRODUCT_TYPE"
          ? "productTypeId"
          : "categoryId";
    try {
      await save({
        id: d.id,
        body: {
          name: d.name,
          scope: d.scope,
          [key]: d.target || undefined,
          dailyMax: Number(d.dailyMax),
          isActive: d.isActive,
        },
      }).unwrap();
      setD(null);
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">
          Kitchen capacity
        </h1>
        <p className="text-sm text-cocoa/80">
          Made-to-order items need a delivery day. A rule caps how many units
          the kitchen takes for one day; checkout only offers days with room,
          and two customers can never take the last slot.
        </p>
      </div>

      <section className="space-y-4" aria-labelledby="rules">
        <div className="flex items-center justify-between">
          <h2 id="rules" className="text-xl font-medium">
            Daily limits
          </h2>
          {may ? (
            <Button
              onClick={() => {
                setD(blank);
              }}
            >
              New limit
            </Button>
          ) : null}
        </div>
        {d ? (
          <form
            className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-5 sm:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <Field id="rn" label="Name">
              <Input
                id="rn"
                value={d.name}
                onChange={(e) => setD({ ...d, name: e.target.value })}
                placeholder="Celebration cakes"
              />
            </Field>
            <Field id="rs" label="Applies to">
              <Select
                id="rs"
                value={d.scope}
                onChange={(e) =>
                  setD({ ...d, scope: e.target.value as Scope, target: "" })
                }
              >
                {(Object.keys(SCOPE_LABEL) as Scope[]).map((s) => (
                  <option key={s} value={s}>
                    {SCOPE_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="rt" label={SCOPE_LABEL[d.scope]}>
              <Select
                id="rt"
                value={d.target}
                onChange={(e) => setD({ ...d, target: e.target.value })}
              >
                <option value="">Choose…</option>
                {targets[d.scope].map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="rm" label="Units per day">
              <Input
                id="rm"
                inputMode="numeric"
                value={d.dailyMax}
                onChange={(e) => setD({ ...d, dailyMax: e.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-4">
              <input
                type="checkbox"
                checked={d.isActive}
                onChange={(e) => setD({ ...d, isActive: e.target.checked })}
                className="size-4"
              />{" "}
              Switched on
            </label>
            <div className="flex gap-2 sm:col-span-4">
              <Button type="submit" disabled={saving} loading={saving}>
                {"Save"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setD(null)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : null}
        {rules.isLoading ? <Loading /> : null}
        {rules.isError ? (
          <p role="alert" className="text-burgundy">
            {apiMessage(rules.error, "Could not load the capacity rules")}
          </p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-biscuit text-cocoa/70">
              <tr>
                <th className="py-2">Name</th>
                <th>Applies to</th>
                <th>Per day</th>
                <th>State</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rules.data?.map((r) => (
                <tr key={r.id} className="border-b border-biscuit/60">
                  <td className="py-2">{r.name}</td>
                  <td>
                    {SCOPE_LABEL[r.scope]}: {labelOf(r)}
                  </td>
                  <td>{r.dailyMax}</td>
                  <td>
                    <Badge>{r.isActive ? "On" : "Off"}</Badge>
                  </td>
                  <td className="text-end">
                    {may ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setD({
                            id: r.id,
                            name: r.name,
                            scope: r.scope,
                            target: targetOf(r),
                            dailyMax: String(r.dailyMax),
                            isActive: r.isActive,
                          })
                        }
                      >
                        Edit
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rules.data?.length === 0 ? (
          <p className="text-sm">
            No limits yet: made-to-order items can be ordered for any open day.
          </p>
        ) : null}
      </section>

      <section className="space-y-4" aria-labelledby="closed">
        <h2 id="closed" className="text-xl font-medium">
          Closed days
        </h2>
        {may ? (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void addBlackout(closed)
                .unwrap()
                .then(() => {
                  setClosed({ date: "", reason: "" });
                })
                .catch(shownByNotice);
            }}
          >
            <Field id="bd" label="Date">
              <Input
                id="bd"
                type="date"
                value={closed.date}
                onChange={(e) => setClosed({ ...closed, date: e.target.value })}
              />
            </Field>
            <Field id="br" label="Reason">
              <Input
                id="br"
                value={closed.reason}
                onChange={(e) =>
                  setClosed({ ...closed, reason: e.target.value })
                }
                placeholder="Eid holiday"
              />
            </Field>
            <Button type="submit" variant="outline">
              Close this day
            </Button>
          </form>
        ) : null}
        {blackouts.isLoading ? <Loading rows={2} /> : null}
        {blackouts.isError ? (
          <p role="alert" className="text-sm text-burgundy">
            {apiMessage(blackouts.error, "Could not load the closed days")}
          </p>
        ) : null}
        <ul className="space-y-2 text-sm">
          {blackouts.data?.map((b) => (
            <li key={b.id} className="flex items-center gap-3">
              <span className="w-28">{b.date}</span>
              <span className="flex-1">{b.reason}</span>
              {may ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void removeBlackout(b.id)}
                >
                  Reopen
                </Button>
              ) : null}
            </li>
          ))}
          {blackouts.data?.length === 0 ? <li>No closed days ahead.</li> : null}
        </ul>
      </section>
    </div>
  );
}
