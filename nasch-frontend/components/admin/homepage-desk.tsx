"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { HomeSectionsDesk } from "@/components/admin/home-sections-desk";
import { ImageUpload } from "@/components/admin/image-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toDhakaInput } from "@/lib/admin/campaigns";
import {
  bannerSchema,
  toBannerBody,
  type BannerValues,
} from "@/lib/admin/content";
import {
  PAGE_BANNER_KEYS,
  PAGE_BANNER_LABEL,
  type PageBannerKey,
} from "@/lib/content/types";
import { formatDhakaDateTime } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import {
  useBannersQuery,
  useDeleteBannerMutation,
  useSaveBannerMutation,
  type Banner,
  type BannerState,
} from "@/lib/store/content-api";
import { Loading } from "@/components/ui/loading";
import { useLeaveGuard } from "@/lib/use-leave-guard";
import { confirmAction } from "@/lib/confirm";

const BANNER_STATE: Record<BannerState, string> = {
  LIVE: "Showing",
  SCHEDULED: "Scheduled",
  OFF: "Off",
  ENDED: "Ended",
};

/** The homepage: its sections in order (D-81) and the banners they show (M-45). */
export function HomepageDesk() {
  return (
    <div className="space-y-10">
      <h1 className="font-display text-3xl font-semibold">Homepage</h1>
      <HomeSectionsDesk />
      <Banners />
    </div>
  );
}

function Banners() {
  const q = useBannersQuery();
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const [remove] = useDeleteBannerMutation();
  return (
    <section aria-labelledby="banners" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="banners" className="text-xl font-semibold">
          Banners
        </h2>
        {editing ? null : (
          <Button size="sm" onClick={() => setEditing("new")}>
            New banner
          </Button>
        )}
      </div>
      {editing ? (
        <BannerForm
          key={editing === "new" ? "new" : editing.id}
          banner={editing === "new" ? null : editing}
          onDone={() => setEditing(null)}
        />
      ) : null}
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(q.error, "Could not load banners")}
        </p>
      ) : !q.data?.length ? (
        <p className="text-sm text-cocoa/80">
          No banners. Without a hero banner the homepage shows its standard
          welcome.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-biscuit text-left">
                <th className="py-2 font-medium">Banner</th>
                <th className="py-2 font-medium">Where</th>
                <th className="py-2 font-medium">When</th>
                <th className="py-2 font-medium">State</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {q.data.map((b) => (
                <tr key={b.id} className="border-b border-biscuit/60">
                  <td className="py-2">
                    <span className="font-medium">{b.titleEn}</span>
                  </td>
                  <td className="py-2">
                    {b.placement === "PAGE"
                      ? `Top of ${PAGE_BANNER_LABEL[b.pageKey as PageBannerKey] ?? b.pageKey}`
                      : b.placement === "HERO"
                        ? "Hero"
                        : "Offer"}{" "}
                    · #{b.sortOrder}
                  </td>
                  <td className="py-2 text-cocoa/80">
                    {b.startsAt ? formatDhakaDateTime(b.startsAt) : "Now"}
                    {" → "}
                    {b.endsAt ? formatDhakaDateTime(b.endsAt) : "no end"}
                  </td>
                  <td className="py-2">
                    <Badge>{BANNER_STATE[b.state]}</Badge>
                  </td>
                  <td className="py-2 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing(b)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: `Delete the banner "${b.titleEn}"?`,
                          body: "It comes off the home page at once.",
                          confirmLabel: "Delete banner",
                          tone: "danger",
                        });
                        if (!ok) return;
                        try {
                          await remove(b.id).unwrap();
                        } catch {
                          // The notice says why (D-110).
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function BannerForm({
  banner,
  onDone,
}: {
  banner: Banner | null;
  onDone: () => void;
}) {
  const form = useForm<BannerValues>({
    resolver: zodResolver(bannerSchema),
    defaultValues: {
      placement: banner?.placement ?? "HERO",
      pageKey: banner?.pageKey ?? "",
      titleEn: banner?.titleEn ?? "",
      textEn: banner?.textEn ?? "",
      ctaEn: banner?.ctaEn ?? "",
      href: banner?.href ?? "",
      imageUrl: banner?.imageUrl ?? "",
      startsAt: toDhakaInput(banner?.startsAt),
      endsAt: toDhakaInput(banner?.endsAt),
      isActive: banner?.isActive ?? false,
      sortOrder: banner?.sortOrder ?? 0,
    },
  });
  const [image, setImage] = useState(banner?.imageUrl ?? "");
  useLeaveGuard(form.formState.isDirty || image !== (banner?.imageUrl ?? ""));
  const [save, saving] = useSaveBannerMutation();
  const e = form.formState.errors;
  const placement = useWatch({ control: form.control, name: "placement" });
  const text = (name: "titleEn" | "textEn" | "ctaEn", label: string) => (
    <Field id={`b-${name}`} label={label} error={e[name]?.message}>
      <Input id={`b-${name}`} {...form.register(name)} />
    </Field>
  );

  return (
    <form
      noValidate
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-4"
      onSubmit={form.handleSubmit(async (v) => {
        try {
          await save({
            id: banner?.id,
            body: toBannerBody(bannerSchema.parse({ ...v, imageUrl: image })),
          }).unwrap();
          onDone();
        } catch {
          // The notice says why (D-110).
        }
      })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="b-placement" label="Where">
          <Select id="b-placement" {...form.register("placement")}>
            <option value="HERO">
              Hero (top of the homepage; the slider shows every live one)
            </option>
            <option value="PROMO">Offer (row of up to three)</option>
            <option value="PAGE">Top of a page (behind its title)</option>
          </Select>
        </Field>
        {placement === "PAGE" ? (
          <Field
            id="b-page"
            label="Which page"
            hint="The first live banner for a page shows; its picture sits behind the page's title"
            error={e.pageKey?.message}
          >
            <Select id="b-page" {...form.register("pageKey")}>
              <option value="">Choose…</option>
              {PAGE_BANNER_KEYS.map((k) => (
                <option key={k} value={k}>
                  {PAGE_BANNER_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field
          id="b-sort"
          label="Order"
          hint="Lower comes first"
          error={e.sortOrder?.message}
        >
          <Input
            id="b-sort"
            type="number"
            min={0}
            {...form.register("sortOrder")}
          />
        </Field>
        {text("titleEn", "Title")}
        {text("textEn", "Text (optional)")}
        {text("ctaEn", "Button (optional)")}
        <Field
          id="b-href"
          label="Goes to"
          hint="A path such as /collection/eid or an https:// address"
          error={e.href?.message}
        >
          <Input id="b-href" {...form.register("href")} />
        </Field>
        <div className="space-y-1.5">
          <span className="block text-sm font-medium">Image (optional)</span>
          {image ? (
            <div className="flex items-center gap-2">
              <span className="max-w-xs truncate font-mono text-xs">
                {image}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setImage("")}
              >
                Remove
              </Button>
            </div>
          ) : (
            <ImageUpload label="Upload image" onUploaded={setImage} />
          )}
        </div>
        <Field id="b-start" label="Shows from (Dhaka time, optional)">
          <Input
            id="b-start"
            type="datetime-local"
            {...form.register("startsAt")}
          />
        </Field>
        <Field id="b-end" label="Until (optional)" error={e.endsAt?.message}>
          <Input
            id="b-end"
            type="datetime-local"
            {...form.register("endsAt")}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-cocoa"
          {...form.register("isActive")}
        />
        On (shown while inside its dates)
      </label>
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={saving.isLoading}
          loading={saving.isLoading}
        >
          {"Save banner"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
