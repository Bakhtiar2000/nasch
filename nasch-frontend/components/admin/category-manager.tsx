"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { categoryName, categoryOptions } from "@/lib/admin/category-options";
import type { AdminCategory } from "@/lib/admin/types";
import { can } from "@/lib/permissions";
import {
  useAdminCategoriesQuery,
  useDeleteCategoryMutation,
  useSaveCategoryMutation,
} from "@/lib/store/admin-api";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";

interface Draft {
  id?: string;
  slug: string;
  parentId: string;
  nameEn: string;
  nameBn: string;
  sortOrder: string;
  isActive: boolean;
}
const blank: Draft = {
  slug: "",
  parentId: "",
  nameEn: "",
  nameBn: "",
  sortOrder: "0",
  isActive: true,
};

const toDraft = (c: AdminCategory): Draft => ({
  id: c.id,
  slug: c.slug,
  parentId: c.parentId ?? "",
  nameEn: c.translations.find((t) => t.locale === "en")?.name ?? "",
  nameBn: c.translations.find((t) => t.locale === "bn")?.name ?? "",
  sortOrder: String(c.sortOrder),
  isActive: c.isActive,
});

export function CategoryManager() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "products.manage");
  const { data, isLoading, isError, error } = useAdminCategoriesQuery();
  const [save, { isLoading: saving }] = useSaveCategoryMutation();
  const [remove] = useDeleteCategoryMutation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return <p role="status">Loading…</p>;
  if (isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Could not load categories")}
      </p>
    );
  const rows = categoryOptions(data ?? []);
  const byId = new Map((data ?? []).map((c) => [c.id, c]));

  const submit = async () => {
    if (!draft) return;
    const translations = [
      draft.nameEn.trim() && { locale: "en", name: draft.nameEn.trim() },
      draft.nameBn.trim() && { locale: "bn", name: draft.nameBn.trim() },
    ].filter(Boolean);
    if (!translations.length)
      return setMessage("Give the category a name in at least one language.");
    try {
      await save({
        id: draft.id,
        body: {
          slug: draft.slug.trim() || undefined,
          parentId: draft.parentId || null,
          sortOrder: Number(draft.sortOrder) || 0,
          isActive: draft.isActive,
          translations,
        },
      }).unwrap();
      setDraft(null);
      setMessage(null);
    } catch (e) {
      setMessage(apiMessage(e, "Could not save the category"));
    }
  };

  const del = async (c: AdminCategory) => {
    try {
      await remove(c.id).unwrap();
      setMessage(null);
    } catch (e) {
      setMessage(apiMessage(e, "Could not delete the category"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">Categories</h1>
        {may ? (
          <Button
            onClick={() => {
              setDraft(blank);
              setMessage(null);
            }}
          >
            New category
          </Button>
        ) : null}
      </div>
      {message ? (
        <p
          role="alert"
          className="rounded-md border border-burgundy bg-burgundy/10 p-3 text-sm text-burgundy"
        >
          {message}
        </p>
      ) : null}

      {draft ? (
        <form
          className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field id="c-en" label="Name (English)">
            <Input
              id="c-en"
              value={draft.nameEn}
              onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
            />
          </Field>
          <Field id="c-bn" label="Name (বাংলা)">
            <Input
              id="c-bn"
              lang="bn"
              value={draft.nameBn}
              onChange={(e) => setDraft({ ...draft, nameBn: e.target.value })}
            />
          </Field>
          <Field id="c-parent" label="Parent" hint="At most three levels.">
            <Select
              id="c-parent"
              value={draft.parentId}
              onChange={(e) => setDraft({ ...draft, parentId: e.target.value })}
            >
              <option value="">None (top level)</option>
              {rows
                .filter((r) => r.id !== draft.id)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {"— ".repeat(r.depth)}
                    {r.label}
                  </option>
                ))}
            </Select>
          </Field>
          <Field
            id="c-slug"
            label="URL slug"
            hint="Blank makes one from the name."
          >
            <Input
              id="c-slug"
              value={draft.slug}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
            />
          </Field>
          <Field id="c-sort" label="Order">
            <Input
              id="c-sort"
              inputMode="numeric"
              value={draft.sortOrder}
              onChange={(e) =>
                setDraft({ ...draft, sortOrder: e.target.value })
              }
            />
          </Field>
          <label className="flex items-center gap-2 self-end pb-3 text-sm">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(e) =>
                setDraft({ ...draft, isActive: e.target.checked })
              }
              className="size-4"
            />{" "}
            Visible in the shop
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setMessage(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      <table className="w-full text-left text-sm">
        <thead className="border-b border-biscuit text-cocoa/70">
          <tr>
            <th className="py-2">Name</th>
            <th>Slug</th>
            <th>Products</th>
            <th>Shop</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = byId.get(r.id)!;
            return (
              <tr key={c.id} className="border-b border-biscuit/60">
                <td
                  className="py-2"
                  style={{ paddingInlineStart: `${r.depth * 1.25}rem` }}
                >
                  {categoryName(c)}
                </td>
                <td>{c.slug}</td>
                <td>{c.activeProducts}</td>
                <td>{c.isActive ? "Visible" : "Hidden"}</td>
                <td className="space-x-2 text-end">
                  {may ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setDraft(toDraft(c));
                          setMessage(null);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void del(c)}
                      >
                        Delete
                      </Button>
                    </>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
