"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImageUpload } from "@/components/admin/image-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toDhakaInput } from "@/lib/admin/campaigns";
import {
  bannerSchema,
  move,
  toBannerBody,
  type BannerValues,
} from "@/lib/admin/content";
import { formatDhakaDateTime } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import {
  useBannersQuery,
  useDeleteBannerMutation,
  useHomeSectionsQuery,
  useSaveBannerMutation,
  useSaveHomeSectionsMutation,
  type Banner,
  type BannerState,
  type HomeSection,
} from "@/lib/store/content-api";

const SECTION_LABEL: Record<string, string> = {
  hero: "Hero (the first live hero banner, else the standard one)",
  promos: "Offer banners (up to three live ones)",
  categories: "Shop by category",
  featured: "Favourites (featured products)",
  collections: "Collections",
  posts: "From our journal (three newest posts)",
  newsletter: "Newsletter sign-up",
};

const BANNER_STATE: Record<BannerState, string> = {
  LIVE: "Showing",
  SCHEDULED: "Scheduled",
  OFF: "Off",
  ENDED: "Ended",
};

/** The homepage: which sections, in what order, and the banners it shows (M-45). */
export function HomepageDesk() {
  return (
    <div className="space-y-10">
      <h1 className="font-display text-3xl font-semibold">Homepage</h1>
      <Sections />
      <Banners />
    </div>
  );
}

type Msg = { ok: boolean; text: string } | null;

function Sections() {
  const q = useHomeSectionsQuery();
  // Kept here: a save refetches the list and remounts the editor.
  const [msg, setMsg] = useState<Msg>(null);
  if (q.isLoading) return <p>Loading…</p>;
  if (q.isError || !q.data)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(q.error, "Could not load the homepage")}
      </p>
    );
  return (
    <SectionList
      key={JSON.stringify(q.data)}
      initial={q.data}
      msg={msg}
      setMsg={setMsg}
    />
  );
}

function SectionList({
  initial,
  msg,
  setMsg,
}: {
  initial: HomeSection[];
  msg: Msg;
  setMsg: (m: Msg) => void;
}) {
  const [list, setList] = useState(initial);
  const [save, saving] = useSaveHomeSectionsMutation();
  const changed = JSON.stringify(list) !== JSON.stringify(initial);
  return (
    <section aria-labelledby="sections" className="space-y-3">
      <h2 id="sections" className="text-xl font-semibold">
        Sections
      </h2>
      <p className="text-sm text-cocoa/70">
        Top to bottom as the shop shows them.
      </p>
      <ol className="divide-y divide-biscuit rounded-lg border border-biscuit">
        {list.map((s, i) => (
          <li key={s.key} className="flex items-center gap-3 px-3 py-2 text-sm">
            <label className="flex flex-1 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-cocoa"
                checked={s.isActive}
                onChange={(e) =>
                  setList(
                    list.map((x) =>
                      x.key === s.key
                        ? { ...x, isActive: e.target.checked }
                        : x,
                    ),
                  )
                }
              />
              <span className={s.isActive ? "" : "text-cocoa/50 line-through"}>
                {SECTION_LABEL[s.key] ?? s.key}
              </span>
            </label>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Move ${s.key} up`}
              disabled={i === 0}
              onClick={() => setList(move(list, i, -1))}
            >
              ↑
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Move ${s.key} down`}
              disabled={i === list.length - 1}
              onClick={() => setList(move(list, i, 1))}
            >
              ↓
            </Button>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-3">
        <Button
          disabled={!changed || saving.isLoading}
          onClick={async () => {
            setMsg(null);
            try {
              await save(
                list.map((s) => ({ key: s.key, isActive: s.isActive })),
              ).unwrap();
              setMsg({ ok: true, text: "Saved" });
            } catch (e) {
              setMsg({ ok: false, text: apiMessage(e, "Could not save") });
            }
          }}
        >
          Save order
        </Button>
        {changed ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setList(initial)}
          >
            Undo changes
          </Button>
        ) : null}
        {msg ? (
          <p
            role={msg.ok ? "status" : "alert"}
            className={msg.ok ? "text-sm" : "text-sm text-burgundy"}
          >
            {msg.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function Banners() {
  const q = useBannersQuery();
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const [remove] = useDeleteBannerMutation();
  const [problem, setProblem] = useState<string | null>(null);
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
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {q.isLoading ? (
        <p>Loading…</p>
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
                  <span className="block text-cocoa/70">{b.titleBn}</span>
                </td>
                <td className="py-2">
                  {b.placement === "HERO" ? "Hero" : "Offer"} · #{b.sortOrder}
                </td>
                <td className="py-2 text-cocoa/80">
                  {b.startsAt ? formatDhakaDateTime(b.startsAt, "en") : "Now"}
                  {" → "}
                  {b.endsAt ? formatDhakaDateTime(b.endsAt, "en") : "no end"}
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
                      if (!confirm(`Delete the banner "${b.titleEn}"?`)) return;
                      setProblem(null);
                      try {
                        await remove(b.id).unwrap();
                      } catch (e) {
                        setProblem(apiMessage(e, "Could not delete"));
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
      titleBn: banner?.titleBn ?? "",
      titleEn: banner?.titleEn ?? "",
      textBn: banner?.textBn ?? "",
      textEn: banner?.textEn ?? "",
      ctaBn: banner?.ctaBn ?? "",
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
  const [save, saving] = useSaveBannerMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const e = form.formState.errors;
  const text = (
    name: "titleBn" | "titleEn" | "textBn" | "textEn" | "ctaBn" | "ctaEn",
    label: string,
  ) => (
    <Field id={`b-${name}`} label={label} error={e[name]?.message}>
      <Input
        id={`b-${name}`}
        lang={name.endsWith("Bn") ? "bn" : undefined}
        {...form.register(name)}
      />
    </Field>
  );

  return (
    <form
      noValidate
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-4"
      onSubmit={form.handleSubmit(async (v) => {
        setProblem(null);
        try {
          await save({
            id: banner?.id,
            body: toBannerBody(bannerSchema.parse({ ...v, imageUrl: image })),
          }).unwrap();
          onDone();
        } catch (err) {
          setProblem(apiMessage(err, "Could not save the banner"));
        }
      })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="b-placement" label="Where">
          <Select id="b-placement" {...form.register("placement")}>
            <option value="HERO">Hero (top of the homepage)</option>
            <option value="PROMO">Offer (row of up to three)</option>
          </Select>
        </Field>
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
        {text("titleBn", "Title (Bengali)")}
        {text("titleEn", "Title (English)")}
        {text("textBn", "Text (Bengali, optional)")}
        {text("textEn", "Text (English, optional)")}
        {text("ctaBn", "Button (Bengali, optional)")}
        {text("ctaEn", "Button (English, optional)")}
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
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving.isLoading}>
          {saving.isLoading ? "Saving…" : "Save banner"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
