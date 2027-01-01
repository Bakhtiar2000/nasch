"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  categoryName,
  categoryOptions,
  launchCategory,
} from "@/lib/admin/category-options";
import { siteConfig } from "@/site.config";
import {
  emptyProduct,
  emptyVariant,
  formProblems,
  fromServer,
  toPayload,
} from "@/lib/admin/product-form";
import type { ProductForm, VariantForm } from "@/lib/admin/types";
import {
  BADGE_HINT,
  BADGE_LABEL,
  orderBadges,
  PRODUCT_BADGES,
} from "@/lib/catalogue/badges";
import { can } from "@/lib/permissions";
import {
  useAdminCategoriesQuery,
  useAdminProductQuery,
  useProductTypesQuery,
  useSaveProductMutation,
  useUploadImageMutation,
} from "@/lib/store/admin-api";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import { ProductQuestionsPanel } from "./questions-desk";
import { SeoPanel } from "./seo-panel";
import { Loading } from "@/components/ui/loading";
import { useLeaveGuard } from "@/lib/use-leave-guard";
import { Spinner } from "@/components/ui/spinner";

const card = "rounded-lg border border-biscuit bg-ivory p-5 space-y-4";

export function ProductEditor({ id }: { id?: string }) {
  const router = useRouter();
  const user = useAppSelector((s) => s.auth.user);
  const mayCost = can(user, "products.costs");
  const mayEdit = can(user, "products.manage");
  const mayAnswer = can(user, "reviews.moderate");

  const cats = useAdminCategoriesQuery();
  const types = useProductTypesQuery();
  const existing = useAdminProductQuery(id ?? "", { skip: !id });
  const [save, { isLoading: saving }] = useSaveProductMutation();
  const [upload, { isLoading: uploading }] = useUploadImageMutation();

  const [form, setForm] = useState<ProductForm>(emptyProduct);
  const [loaded, setLoaded] = useState(!id);
  const [problems, setProblems] = useState<string[]>([]);
  // Set by every edit, cleared by a save (D-109): leaving asks while it is set.
  const [dirty, setDirty] = useState(false);
  useLeaveGuard(dirty && mayEdit);

  // Adopt the server copy once it arrives (and again after each save).
  if (id && existing.data && !loaded) {
    setForm(fromServer(existing.data as Record<string, unknown>));
    setLoaded(true);
  }

  const type = types.data?.find((t) => t.id === form.productTypeId);
  const axes =
    type?.attributes.filter((a) => a.attribute.role === "VARIANT_AXIS") ?? [];
  const descriptive =
    type?.attributes.filter((a) => a.attribute.role === "DESCRIPTIVE") ?? [];
  const catOptions = useMemo(
    () => categoryOptions(cats.data ?? []),
    [cats.data],
  );
  const made = form.fulfilmentMode === "MADE_TO_ORDER";

  // One category at launch (site.config.ts): a new product is filed under it
  // without asking; an existing product keeps the category it has.
  const categoriesOn = siteConfig.catalogue.categories;
  const launch = categoriesOn
    ? undefined
    : launchCategory(cats.data ?? [], siteConfig.catalogue.defaultCategorySlug);
  if (!categoriesOn && loaded && !form.categoryId && launch)
    setForm((f) => ({ ...f, categoryId: launch.id }));
  const filedUnder = cats.data?.find((c) => c.id === form.categoryId);

  const patch = (p: Partial<ProductForm>) => {
    setForm((f) => ({ ...f, ...p }));
    setDirty(true);
  };
  const setVariant = (i: number, p: Partial<VariantForm>) =>
    patch({
      variants: form.variants.map((v, j) => (j === i ? { ...v, ...p } : v)),
    });
  const setDefault = (i: number) =>
    patch({
      variants: form.variants.map((v, j) => ({ ...v, isDefault: j === i })),
    });
  const setT = (k: keyof ProductForm["translations"]["en"], v: string) =>
    patch({
      translations: {
        en: { ...form.translations.en, [k]: v },
      },
    });

  const submit = async () => {
    const local = formProblems(form);
    if (local.length) {
      setProblems(local);
      document
        .getElementById("product-problems")
        ?.scrollIntoView({ block: "center" });
      return;
    }
    try {
      const res = await save({
        id,
        body: toPayload(form, type, mayCost),
      }).unwrap();
      setProblems([]);
      setDirty(false);
      if (!id) router.replace(`/admin/products/${res.id}`);
      else setLoaded(false); // reload the saved state (ids, slug, publishedAt)
    } catch (e) {
      // Field problems are listed beside the form; anything else is in the
      // notice (D-110).
      const data = (e as { data?: { problems?: string[] } }).data;
      setProblems(data?.problems ?? []);
    }
  };

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      try {
        const { url } = await upload(file).unwrap();
        setForm((f) => ({
          ...f,
          images: [...f.images, { url, altEn: "", variantSku: "" }],
        }));
        setDirty(true);
      } catch {
        // The notice says why (D-110).
      }
    }
  };

  if (id && existing.isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(existing.error, "Product not found")}
      </p>
    );
  if (!loaded || cats.isLoading || types.isLoading) return <Loading />;

  const t = form.translations.en;
  const sections: [string, string][] = [
    ["#basics", "Basics"],
    ["#names", "Names and descriptions"],
    ["#product-seo-title", "Search and sharing"],
    ["#variants", "Variants"],
    ...(descriptive.length
      ? ([["#attrs", "Attributes"]] as [string, string][])
      : []),
    ["#images", "Photos"],
    ...(id && mayAnswer
      ? ([["#product-questions", "Questions"]] as [string, string][])
      : []),
  ];
  return (
    <div className="space-y-6">
      <form
        className="space-y-6 [&_h2]:scroll-mt-40"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        aria-busy={saving}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold">
            {id ? t.name || "Product" : "New product"}
          </h1>
          {mayEdit ? (
            <Button type="submit" disabled={saving} loading={saving}>
              {"Save product"}
            </Button>
          ) : (
            <Badge>Read only</Badge>
          )}
        </div>

        <nav
          aria-label="Sections of this product"
          className="sticky top-[4.5rem] z-20 -mx-1 flex gap-1 overflow-x-auto rounded-lg border border-biscuit bg-cream/95 p-1 text-sm backdrop-blur md:top-[5.5rem]"
        >
          {sections.map(([href, text]) => (
            <a
              key={href}
              href={href}
              className="whitespace-nowrap rounded-md px-3 py-1.5 text-cocoa/80 hover:bg-biscuit/40 hover:text-cocoa focus-visible:outline-2 focus-visible:outline-burgundy"
            >
              {text}
            </a>
          ))}
        </nav>

        {problems.length ? (
          <div
            id="product-problems"
            role="alert"
            tabIndex={-1}
            className="rounded-md border border-burgundy bg-burgundy/10 p-4 text-sm text-burgundy"
          >
            <ul className="list-inside list-disc space-y-1">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <fieldset disabled={!mayEdit} className="space-y-6">
          <section className={card} aria-labelledby="basics">
            <h2 id="basics" className="font-medium">
              Basics
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {categoriesOn ? (
                <Field id="category" label="Category">
                  <Select
                    id="category"
                    value={form.categoryId}
                    onChange={(e) => patch({ categoryId: e.target.value })}
                  >
                    <option value="">Choose…</option>
                    {catOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {"— ".repeat(c.depth)}
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <div className="text-sm">
                  <p className="font-medium">Category</p>
                  <p className="mt-2 text-cocoa/70">
                    {filedUnder
                      ? `Filed under ${categoryName(filedUnder)}.`
                      : "No category exists yet: add one at /admin/categories first."}{" "}
                    The shop launches with one category, so it is not shown to
                    shoppers (site.config.ts).
                  </p>
                </div>
              )}
              <Field
                id="type"
                label="Product type"
                hint={
                  id
                    ? "A product cannot change its type."
                    : "Decides the variant options and attributes below."
                }
              >
                <Select
                  id="type"
                  value={form.productTypeId}
                  disabled={!!id}
                  onChange={(e) =>
                    patch({
                      productTypeId: e.target.value,
                      variants: form.variants.map((v) => ({
                        ...v,
                        options: {},
                      })),
                      attributes: {},
                    })
                  }
                >
                  <option value="">Choose…</option>
                  {types.data
                    ?.filter((x) => x.isActive)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field
                id="status"
                label="Status"
                hint="Only active products appear in the shop."
              >
                <Select
                  id="status"
                  value={form.status}
                  onChange={(e) =>
                    patch({ status: e.target.value as ProductForm["status"] })
                  }
                >
                  <option value="DRAFT">Draft</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ARCHIVED">Archived</option>
                </Select>
              </Field>
              <Field id="fulfilment" label="How it is fulfilled">
                <Select
                  id="fulfilment"
                  value={form.fulfilmentMode}
                  onChange={(e) =>
                    patch({
                      fulfilmentMode: e.target
                        .value as ProductForm["fulfilmentMode"],
                    })
                  }
                >
                  <option value="STOCKED">Kept in stock</option>
                  <option value="MADE_TO_ORDER">Made to order</option>
                </Select>
              </Field>
              {made ? (
                <Field id="lead" label="Lead time (hours)">
                  <Input
                    id="lead"
                    inputMode="numeric"
                    value={form.leadTimeHours}
                    onChange={(e) => patch({ leadTimeHours: e.target.value })}
                  />
                </Field>
              ) : null}
              <Field id="shelf" label="Shelf life (days)">
                <Input
                  id="shelf"
                  inputMode="numeric"
                  value={form.shelfLifeDays}
                  onChange={(e) => patch({ shelfLifeDays: e.target.value })}
                />
              </Field>
              <Field
                id="slug"
                label="URL slug"
                hint="Leave blank to make one from the name."
              >
                <Input
                  id="slug"
                  value={form.slug}
                  onChange={(e) => patch({ slug: e.target.value })}
                />
              </Field>
              <fieldset className="rounded-xl border border-biscuit/70 p-3 sm:col-span-2">
                <legend className="px-1 text-sm font-medium">
                  Shop labels
                </legend>
                <p className="mb-2 text-xs text-cocoa/70">
                  Shown on the product’s card and page. Kept with the product
                  when you save, for new products too.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(e) => patch({ isFeatured: e.target.checked })}
                      className="mt-0.5 size-4 accent-cocoa"
                    />
                    <span>
                      Featured
                      <span className="block text-xs text-cocoa/70">
                        Listed under “Favourites” on the home page
                      </span>
                    </span>
                  </label>
                  {PRODUCT_BADGES.map((b) => (
                    <label key={b} className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.badges.includes(b)}
                        onChange={(e) =>
                          patch({
                            badges: e.target.checked
                              ? orderBadges([...form.badges, b])
                              : form.badges.filter((x) => x !== b),
                          })
                        }
                        className="mt-0.5 size-4 accent-cocoa"
                      />
                      <span>
                        {BADGE_LABEL[b]}
                        <span className="block text-xs text-cocoa/70">
                          {BADGE_HINT[b]}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {!made ? (
                <label className="flex items-center gap-2 self-end pb-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.trackBatches}
                    onChange={(e) => patch({ trackBatches: e.target.checked })}
                    className="size-4"
                  />
                  Track by lot (expiry dates, first-expiry-first-out)
                </label>
              ) : null}
            </div>
          </section>

          <section className={card} aria-labelledby="names">
            <h2 id="names" className="font-medium">
              Names and descriptions
            </h2>
            <Field id="name" label="Name">
              <Input
                id="name"
                value={t.name}
                onChange={(e) => setT("name", e.target.value)}
              />
            </Field>
            <Field id="short" label="Short description">
              <Input
                id="short"
                value={t.shortDescription}
                onChange={(e) => setT("shortDescription", e.target.value)}
              />
            </Field>
            <Field id="desc" label="Description">
              <Textarea
                id="desc"
                value={t.description}
                onChange={(e) => setT("description", e.target.value)}
              />
            </Field>
            <Field id="storage" label="Storage instructions">
              <Input
                id="storage"
                value={t.storageInstructions}
                onChange={(e) => setT("storageInstructions", e.target.value)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="mt" label="SEO title">
                <Input
                  id="mt"
                  value={t.metaTitle}
                  onChange={(e) => setT("metaTitle", e.target.value)}
                />
              </Field>
              <Field id="md" label="SEO description">
                <Input
                  id="md"
                  value={t.metaDescription}
                  onChange={(e) => setT("metaDescription", e.target.value)}
                />
              </Field>
            </div>
          </section>

          <SeoPanel
            id="product-seo"
            title={t.metaTitle || t.name}
            description={t.metaDescription || t.shortDescription}
            path={form.id ? `/product/${form.slug}` : null}
            imageUrl={form.images[0]?.url}
            imageAlts={form.images.map((i) => i.altEn)}
            noindex={form.noindex}
            onNoindexChange={(noindex) => patch({ noindex })}
          />

          <section className={card} aria-labelledby="variants">
            <div className="flex items-center justify-between">
              <h2 id="variants" className="font-medium">
                Variants
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={
                  !!type && axes.length === 0 && form.variants.length >= 1
                }
                onClick={() =>
                  patch({ variants: [...form.variants, emptyVariant()] })
                }
              >
                Add variant
              </Button>
            </div>
            {type && axes.length === 0 ? (
              <p className="text-sm text-cocoa/70">
                This product type has no variant options, so it has a single
                variant.
              </p>
            ) : null}
            <ul className="space-y-4">
              {form.variants.map((v, i) => (
                <li
                  key={v.id ?? i}
                  className="space-y-3 rounded-md border border-biscuit/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="default-variant"
                        checked={v.isDefault}
                        onChange={() => setDefault(i)}
                      />
                      Default variant
                    </label>
                    {form.variants.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          patch({
                            variants: form.variants.filter((_, j) => j !== i),
                          })
                        }
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {axes.map((a) => (
                      <Field
                        key={a.attributeId}
                        id={`v${i}-${a.attribute.key}`}
                        label={a.attribute.name}
                      >
                        <Select
                          id={`v${i}-${a.attribute.key}`}
                          value={v.options[a.attributeId] ?? ""}
                          onChange={(e) =>
                            setVariant(i, {
                              options: {
                                ...v.options,
                                [a.attributeId]: e.target.value,
                              },
                            })
                          }
                        >
                          <option value="">Choose…</option>
                          {a.attribute.options.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    ))}
                    <Field id={`v${i}-sku`} label="SKU">
                      <Input
                        id={`v${i}-sku`}
                        value={v.sku}
                        onChange={(e) => setVariant(i, { sku: e.target.value })}
                      />
                    </Field>
                    <Field id={`v${i}-price`} label="Price (৳)">
                      <Input
                        id={`v${i}-price`}
                        inputMode="decimal"
                        value={v.price}
                        onChange={(e) =>
                          setVariant(i, { price: e.target.value })
                        }
                      />
                    </Field>
                    <Field id={`v${i}-cmp`} label="Compare-at (৳)">
                      <Input
                        id={`v${i}-cmp`}
                        inputMode="decimal"
                        value={v.compareAtPrice}
                        onChange={(e) =>
                          setVariant(i, { compareAtPrice: e.target.value })
                        }
                      />
                    </Field>
                    {mayCost ? (
                      <Field id={`v${i}-cost`} label="Cost (৳)">
                        <Input
                          id={`v${i}-cost`}
                          inputMode="decimal"
                          value={v.costPrice}
                          onChange={(e) =>
                            setVariant(i, { costPrice: e.target.value })
                          }
                        />
                      </Field>
                    ) : null}
                    {!made ? (
                      <Field id={`v${i}-stock`} label="Stock">
                        <Input
                          id={`v${i}-stock`}
                          inputMode="numeric"
                          value={v.stockQuantity}
                          onChange={(e) =>
                            setVariant(i, { stockQuantity: e.target.value })
                          }
                        />
                      </Field>
                    ) : null}
                    <Field id={`v${i}-low`} label="Low-stock alert at">
                      <Input
                        id={`v${i}-low`}
                        inputMode="numeric"
                        value={v.lowStockThreshold}
                        onChange={(e) =>
                          setVariant(i, { lowStockThreshold: e.target.value })
                        }
                      />
                    </Field>
                    <Field id={`v${i}-wt`} label="Weight (g)">
                      <Input
                        id={`v${i}-wt`}
                        inputMode="numeric"
                        value={v.weightGrams}
                        onChange={(e) =>
                          setVariant(i, { weightGrams: e.target.value })
                        }
                      />
                    </Field>
                    <Field id={`v${i}-st`} label="Status">
                      <Select
                        id={`v${i}-st`}
                        value={v.status}
                        onChange={(e) =>
                          setVariant(i, {
                            status: e.target.value as VariantForm["status"],
                          })
                        }
                      >
                        <option value="ACTIVE">Active</option>
                        <option value="DRAFT">Hidden</option>
                      </Select>
                    </Field>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {descriptive.length ? (
            <section className={card} aria-labelledby="attrs">
              <h2 id="attrs" className="font-medium">
                Attributes
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {descriptive.map(({ attribute: a, isRequired }) => {
                  const val = form.attributes[a.id] ?? {
                    optionIds: [],
                    valueNumber: "",
                    valueText: "",
                    valueBool: null,
                  };
                  const set = (p: Partial<typeof val>) =>
                    patch({
                      attributes: {
                        ...form.attributes,
                        [a.id]: { ...val, ...p },
                      },
                    });
                  const label = `${a.name}${isRequired ? " *" : ""}${a.unit ? ` (${a.unit})` : ""}`;
                  if (a.kind === "SELECT")
                    return (
                      <fieldset key={a.id} className="space-y-1">
                        <legend className="mb-1 text-sm font-medium">
                          {label}
                        </legend>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {a.options.map((o) => (
                            <label
                              key={o.id}
                              className="flex items-center gap-1.5 text-sm"
                            >
                              <input
                                type={a.isMulti ? "checkbox" : "radio"}
                                name={`attr-${a.id}`}
                                checked={val.optionIds.includes(o.id)}
                                onChange={(e) =>
                                  set({
                                    optionIds: a.isMulti
                                      ? e.target.checked
                                        ? [...val.optionIds, o.id]
                                        : val.optionIds.filter(
                                            (x) => x !== o.id,
                                          )
                                      : [o.id],
                                  })
                                }
                              />
                              {o.label}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    );
                  if (a.kind === "NUMBER")
                    return (
                      <Field key={a.id} id={`a-${a.id}`} label={label}>
                        <Input
                          id={`a-${a.id}`}
                          inputMode="decimal"
                          value={val.valueNumber}
                          onChange={(e) => set({ valueNumber: e.target.value })}
                        />
                      </Field>
                    );
                  if (a.kind === "TEXT")
                    return (
                      <Field key={a.id} id={`a-${a.id}`} label={label}>
                        <Input
                          id={`a-${a.id}`}
                          value={val.valueText}
                          onChange={(e) => set({ valueText: e.target.value })}
                        />
                      </Field>
                    );
                  return (
                    <label
                      key={a.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={val.valueBool === true}
                        onChange={(e) => set({ valueBool: e.target.checked })}
                      />{" "}
                      {label}
                    </label>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className={card} aria-labelledby="images">
            <h2 id="images" className="font-medium">
              Photos
            </h2>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => {
                void onFiles(e.target.files);
                e.target.value = "";
              }}
              aria-label="Add photos"
              disabled={uploading}
            />
            {uploading ? <Spinner label="Uploading photos" /> : null}
            <ul className="grid gap-3 sm:grid-cols-2">
              {form.images.map((img, i) => (
                <li
                  key={img.url + i}
                  className="flex gap-3 rounded-md border border-biscuit/70 p-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt=""
                    className="size-20 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Input
                      aria-label="Alt text (English)"
                      placeholder="Alt text (English)"
                      value={img.altEn}
                      onChange={(e) =>
                        patch({
                          images: form.images.map((x, j) =>
                            j === i ? { ...x, altEn: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <Select
                      aria-label="Shown for"
                      value={img.variantSku}
                      onChange={(e) =>
                        patch({
                          images: form.images.map((x, j) =>
                            j === i ? { ...x, variantSku: e.target.value } : x,
                          ),
                        })
                      }
                    >
                      <option value="">Whole product</option>
                      {form.variants
                        .filter((v) => v.sku.trim())
                        .map((v) => (
                          <option key={v.sku} value={v.sku}>
                            Variant {v.sku}
                          </option>
                        ))}
                    </Select>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={i === 0}
                        onClick={() => {
                          const a = [...form.images];
                          [a[i - 1], a[i]] = [a[i], a[i - 1]];
                          patch({ images: a });
                        }}
                      >
                        Earlier
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={i === form.images.length - 1}
                        onClick={() => {
                          const a = [...form.images];
                          [a[i + 1], a[i]] = [a[i], a[i + 1]];
                          patch({ images: a });
                        }}
                      >
                        Later
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          patch({
                            images: form.images.filter((_, j) => j !== i),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </fieldset>

        {mayEdit && dirty ? (
          <div
            role="region"
            aria-label="Unsaved changes"
            className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-caramel bg-ivory p-3 shadow-lift"
          >
            <p role="status" className="text-sm">
              You have unsaved changes.
            </p>
            <Button type="submit" disabled={saving} loading={saving}>
              {"Save product"}
            </Button>
          </div>
        ) : null}
      </form>
      {/* Its own form-free panel: questions save on their own, not with the product. */}
      {id && mayAnswer ? <ProductQuestionsPanel productId={id} /> : null}
    </div>
  );
}
