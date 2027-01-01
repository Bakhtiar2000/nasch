"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { AdminCollection } from "@/lib/admin/types";
import { can } from "@/lib/permissions";
import {
  useAdminCollectionsQuery,
  useAdminProductsQuery,
  useDeleteCollectionMutation,
  useSaveCollectionMutation,
} from "@/lib/store/admin-api";
import { apiMessage } from "@/lib/store/base-api";
import { shownByNotice } from "@/lib/store/notices";
import { useAppSelector } from "@/lib/store/hooks";
import { ImageUpload } from "./image-upload";
import { SeoPanel } from "./seo-panel";
import { Loading } from "@/components/ui/loading";

interface Draft {
  id?: string;
  slug: string;
  kind: "MANUAL" | "SEASONAL";
  nameEn: string;
  descriptionEn: string;
  imageUrl: string | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  noindex: boolean;
  productIds: string[];
}
const blank: Draft = {
  slug: "",
  kind: "MANUAL",
  nameEn: "",
  descriptionEn: "",
  imageUrl: null,
  startsAt: "",
  endsAt: "",
  isActive: true,
  noindex: false,
  productIds: [],
};
const day = (iso: string | null) => (iso ? iso.slice(0, 16) : "");
const name = (c: AdminCollection) =>
  c.translations.find((t) => t.locale === "en")?.name ??
  c.translations[0]?.name ??
  c.slug;

export function CollectionManager() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "products.manage");
  const list = useAdminCollectionsQuery();
  const products = useAdminProductsQuery({ page: 1, status: "ACTIVE" });
  const [save, { isLoading: saving }] = useSaveCollectionMutation();
  const [remove] = useDeleteCollectionMutation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (list.isLoading) return <Loading />;
  if (list.isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(list.error, "Could not load collections")}
      </p>
    );

  const edit = (c: AdminCollection) => {
    setMessage(null);
    setDraft({
      id: c.id,
      slug: c.slug,
      kind: c.kind,
      isActive: c.isActive,
      noindex: c.noindex,
      productIds: c.productIds,
      nameEn: c.translations.find((t) => t.locale === "en")?.name ?? "",
      descriptionEn:
        c.translations.find((t) => t.locale === "en")?.description ?? "",
      imageUrl: c.imageUrl,
      startsAt: day(c.startsAt),
      endsAt: day(c.endsAt),
    });
  };

  const submit = async () => {
    if (!draft) return;
    // The picture and description are sent back as they are: the API stores
    // a missing one as none, so leaving them out used to wipe them.
    const translations = [
      draft.nameEn.trim() && {
        locale: "en",
        name: draft.nameEn.trim(),
        description: draft.descriptionEn.trim() || undefined,
      },
    ].filter(Boolean);
    if (!translations.length) return setMessage("Give the collection a name.");
    try {
      await save({
        id: draft.id,
        body: {
          slug: draft.slug.trim() || undefined,
          kind: draft.kind,
          isActive: draft.isActive,
          noindex: draft.noindex,
          imageUrl: draft.imageUrl,
          startsAt: draft.startsAt
            ? new Date(draft.startsAt).toISOString()
            : null,
          endsAt: draft.endsAt ? new Date(draft.endsAt).toISOString() : null,
          translations,
          productIds: draft.productIds,
        },
      }).unwrap();
      setDraft(null);
      setMessage(null);
    } catch {
      // The notice says why (D-110).
    }
  };

  const toggle = (id: string) =>
    draft &&
    setDraft({
      ...draft,
      productIds: draft.productIds.includes(id)
        ? draft.productIds.filter((x) => x !== id)
        : [...draft.productIds, id],
    });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">Collections</h1>
        {may ? (
          <Button
            onClick={() => {
              setDraft(blank);
              setMessage(null);
            }}
          >
            New collection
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
          <Field id="k-en" label="Name">
            <Input
              id="k-en"
              value={draft.nameEn}
              onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
            />
          </Field>
          <Field id="k-kind" label="Kind">
            <Select
              id="k-kind"
              value={draft.kind}
              onChange={(e) =>
                setDraft({ ...draft, kind: e.target.value as Draft["kind"] })
              }
            >
              <option value="MANUAL">Hand-picked</option>
              <option value="SEASONAL">Seasonal</option>
            </Select>
          </Field>
          <Field id="k-slug" label="URL slug">
            <Input
              id="k-slug"
              value={draft.slug}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
            />
          </Field>
          <Field
            id="k-from"
            label="Shows from"
            hint="Blank means no start date."
          >
            <Input
              id="k-from"
              type="datetime-local"
              value={draft.startsAt}
              onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })}
            />
          </Field>
          <Field id="k-to" label="Shows until">
            <Input
              id="k-to"
              type="datetime-local"
              value={draft.endsAt}
              onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              id="k-desc"
              label="Description"
              hint="Shown on the collection page and in search results."
            >
              <Textarea
                id="k-desc"
                rows={3}
                maxLength={2000}
                value={draft.descriptionEn}
                onChange={(e) =>
                  setDraft({ ...draft, descriptionEn: e.target.value })
                }
              />
            </Field>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <p className="text-sm font-medium">Picture</p>
            {draft.imageUrl ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={draft.imageUrl}
                  alt=""
                  className="h-20 w-32 rounded object-cover"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDraft({ ...draft, imageUrl: null })}
                >
                  Remove picture
                </Button>
              </div>
            ) : null}
            <ImageUpload
              label={draft.imageUrl ? "Replace picture" : "Upload picture"}
              onUploaded={(imageUrl) => setDraft({ ...draft, imageUrl })}
            />
          </div>
          <div className="sm:col-span-2">
            <SeoPanel
              id="collection-seo"
              title={draft.nameEn}
              description={draft.descriptionEn}
              path={draft.id ? `/collection/${draft.slug}` : null}
              imageUrl={draft.imageUrl}
              noindex={draft.noindex}
              onNoindexChange={(noindex) => setDraft({ ...draft, noindex })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(e) =>
                setDraft({ ...draft, isActive: e.target.checked })
              }
              className="size-4"
            />{" "}
            Switched on
          </label>
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-sm font-medium">
              Products ({draft.productIds.length} chosen)
            </legend>
            <div className="grid max-h-56 gap-1 overflow-auto sm:grid-cols-2">
              {products.data?.data.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.productIds.includes(p.id)}
                    onChange={() => toggle(p.id)}
                  />{" "}
                  {p.name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={saving} loading={saving}>
              {"Save"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDraft(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-biscuit text-cocoa/70">
            <tr>
              <th className="py-2">Name</th>
              <th>Kind</th>
              <th>Products</th>
              <th>Now</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.data?.map((c) => (
              <tr key={c.id} className="border-b border-biscuit/60">
                <td className="py-2">{name(c)}</td>
                <td>{c.kind === "SEASONAL" ? "Seasonal" : "Hand-picked"}</td>
                <td>{c.productIds.length}</td>
                <td>
                  {c.live ? "Live" : c.isActive ? "Scheduled / expired" : "Off"}
                </td>
                <td className="space-x-2 text-end">
                  {may ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => edit(c)}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void remove(c.id).unwrap().catch(shownByNotice)
                        }
                      >
                        Delete
                      </Button>
                    </>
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
