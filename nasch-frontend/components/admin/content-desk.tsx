"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ContentBlocks } from "@/components/content/blocks";
import { ImageUpload } from "@/components/admin/image-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fromDhakaInput, toDhakaInput } from "@/lib/admin/campaigns";
import {
  BLOCK_LABEL,
  blocksProblem,
  contentSchema,
  move,
  newBlock,
  STATE_LABEL,
  toContentBody,
  type ContentValues,
} from "@/lib/admin/content";
import type { Block, BlockType } from "@/lib/content/types";
import { formatDhakaDateTime } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import {
  useContentListQuery,
  useContentOneQuery,
  useCreateContentMutation,
  useDeleteContentMutation,
  usePublishContentMutation,
  useUnpublishContentMutation,
  useUpdateContentMutation,
  type ContentFull,
  type ContentItem,
} from "@/lib/store/content-api";

type Kind = "PAGE" | "POST";
const KIND_LABEL: Record<Kind, string> = { PAGE: "Pages", POST: "Journal posts" };
const path = (kind: Kind, slug: string) =>
  kind === "POST" ? `/blog/${slug}` : `/${slug}`;

/**
 * Pages (about, contact, policies, FAQ) and journal posts, written as blocks
 * of plain text in both languages (D-51). Drafts are private; publishing now
 * or at a Dhaka time makes them public; taking down returns them to draft.
 */
export function ContentDesk() {
  const [kind, setKind] = useState<Kind>("PAGE");
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const list = useContentListQuery(kind);

  if (editing)
    return (
      <Editor
        key={editing}
        id={editing === "new" ? null : editing}
        kind={kind}
        onClose={() => setEditing(null)}
        onCreated={setEditing}
      />
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Pages & journal</h1>
        <Button onClick={() => setEditing("new")}>
          {kind === "PAGE" ? "New page" : "New post"}
        </Button>
      </div>
      <div role="tablist" className="flex gap-2">
        {(["PAGE", "POST"] as const).map((k) => (
          <Button
            key={k}
            role="tab"
            aria-selected={kind === k}
            size="sm"
            variant={kind === k ? "primary" : "outline"}
            onClick={() => setKind(k)}
          >
            {KIND_LABEL[k]}
          </Button>
        ))}
      </div>
      {list.isLoading ? (
        <p>Loading…</p>
      ) : list.isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(list.error, "Could not load content")}
        </p>
      ) : !list.data?.length ? (
        <p className="text-cocoa/80">
          {kind === "PAGE"
            ? "No pages yet. About, contact, delivery and returns policies, and FAQ are pages."
            : "No posts yet."}
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-biscuit text-left">
              <th className="py-2 font-medium">Title</th>
              <th className="py-2 font-medium">Address</th>
              <th className="py-2 font-medium">State</th>
              <th className="py-2 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((c) => (
              <Row key={c.id} item={c} onEdit={() => setEditing(c.id)} />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function StateBadge({ item }: { item: Pick<ContentItem, "state" | "publishAt"> }) {
  return (
    <Badge>
      {STATE_LABEL[item.state]}
      {item.state === "SCHEDULED" && item.publishAt
        ? ` · ${formatDhakaDateTime(item.publishAt, "en")}`
        : ""}
    </Badge>
  );
}

function Row({ item, onEdit }: { item: ContentItem; onEdit: () => void }) {
  return (
    <tr className="border-b border-biscuit/60">
      <td className="py-2">
        <button type="button" onClick={onEdit} className="font-medium hover:underline">
          {item.titleEn}
        </button>
        <span className="block text-cocoa/70">{item.titleBn}</span>
      </td>
      <td className="py-2 font-mono text-xs">{path(item.kind, item.slug)}</td>
      <td className="py-2">
        <StateBadge item={item} />
        {item.showInFooter ? (
          <span className="ml-2 text-xs text-cocoa/70">in footer</span>
        ) : null}
      </td>
      <td className="py-2 text-cocoa/70">
        {formatDhakaDateTime(item.updatedAt, "en")}
      </td>
    </tr>
  );
}

function Editor({
  id,
  kind,
  onClose,
  onCreated,
}: {
  id: string | null;
  kind: Kind;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const one = useContentOneQuery(id ?? "", { skip: !id });
  if (id && one.isLoading) return <p>Loading…</p>;
  if (id && (one.isError || !one.data))
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(one.error, "Not found")}
      </p>
    );
  return (
    <EditorForm
      item={one.data ?? null}
      kind={one.data?.kind ?? kind}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}

function EditorForm({
  item,
  kind,
  onClose,
  onCreated,
}: {
  item: ContentFull | null;
  kind: Kind;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const form = useForm<ContentValues>({
    resolver: zodResolver(contentSchema),
    defaultValues: {
      slug: item?.slug ?? "",
      titleBn: item?.titleBn ?? "",
      titleEn: item?.titleEn ?? "",
      summaryBn: item?.summaryBn ?? "",
      summaryEn: item?.summaryEn ?? "",
      coverUrl: item?.coverUrl ?? "",
      showInFooter: item?.showInFooter ?? false,
    },
  });
  const [blocks, setBlocks] = useState<{ bn: Block[]; en: Block[] }>({
    bn: item?.blocksBn ?? [],
    en: item?.blocksEn ?? [],
  });
  const [lang, setLang] = useState<"bn" | "en">("bn");
  const [preview, setPreview] = useState(false);
  const [when, setWhen] = useState(toDhakaInput(item?.publishAt));
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cover, setCover] = useState(item?.coverUrl ?? "");

  const [create, creating] = useCreateContentMutation();
  const [update, updating] = useUpdateContentMutation();
  const [publish, publishing] = usePublishContentMutation();
  const [unpublish, unpublishing] = useUnpublishContentMutation();
  const [remove, removing] = useDeleteContentMutation();
  const busy =
    creating.isLoading ||
    updating.isLoading ||
    publishing.isLoading ||
    unpublishing.isLoading ||
    removing.isLoading;
  const errors = form.formState.errors;
  const slug = useWatch({ control: form.control, name: "slug" });

  /** Saves the form; returns the id, or null when something is wrong. */
  const save = async (): Promise<string | null> => {
    setProblem(null);
    setNotice(null);
    let values: ContentValues | null = null;
    await form.handleSubmit((v) => {
      values = v;
    })();
    if (!values) return null;
    const bp = blocksProblem(blocks.bn, blocks.en);
    if (bp) {
      setProblem(bp);
      return null;
    }
    const body = toContentBody(
      { ...(values as ContentValues), coverUrl: cover },
      blocks.bn,
      blocks.en,
    );
    try {
      if (item) {
        await update({ id: item.id, body }).unwrap();
        return item.id;
      }
      const created = await create({ ...body, kind }).unwrap();
      onCreated(created.id);
      return created.id;
    } catch (e) {
      setProblem(apiMessage(e, "Could not save"));
      return null;
    }
  };

  const doPublish = async (at?: string) => {
    const id = await save();
    if (!id) return;
    try {
      const r = await publish({ id, publishAt: at }).unwrap();
      setNotice(
        r.state === "SCHEDULED"
          ? `Scheduled for ${formatDhakaDateTime(r.publishAt!, "en")} (Dhaka)`
          : "Published. The shop shows it within a few minutes.",
      );
    } catch (e) {
      setProblem(apiMessage(e, "Could not publish"));
    }
  };

  const current = blocks[lang];
  const setCurrent = (next: Block[]) => setBlocks({ ...blocks, [lang]: next });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" onClick={onClose} className="text-sm hover:underline">
            ← {KIND_LABEL[kind]}
          </button>
          <h1 className="font-display text-3xl font-semibold">
            {item ? item.titleEn : kind === "PAGE" ? "New page" : "New post"}
          </h1>
        </div>
        {item ? <StateBadge item={item} /> : <Badge>Not saved</Badge>}
      </div>

      <form
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (await save()) setNotice("Saved");
        }}
        className="space-y-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="slug"
            label="Address"
            hint={`Shown at ${path(kind, slug.trim().toLowerCase() || "…")}`}
            error={errors.slug?.message}
          >
            <Input id="slug" {...form.register("slug")} />
          </Field>
          {kind === "PAGE" ? (
            <label className="flex items-center gap-2 self-end pb-3 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-cocoa"
                {...form.register("showInFooter")}
              />
              Link it in the shop footer
            </label>
          ) : (
            <div />
          )}
          <Field id="titleBn" label="Title (Bengali)" error={errors.titleBn?.message}>
            <Input id="titleBn" lang="bn" {...form.register("titleBn")} />
          </Field>
          <Field id="titleEn" label="Title (English)" error={errors.titleEn?.message}>
            <Input id="titleEn" {...form.register("titleEn")} />
          </Field>
          <Field
            id="summaryBn"
            label="Summary (Bengali)"
            hint="Search results and link previews"
            error={errors.summaryBn?.message}
          >
            <Textarea id="summaryBn" lang="bn" rows={2} {...form.register("summaryBn")} />
          </Field>
          <Field id="summaryEn" label="Summary (English)" error={errors.summaryEn?.message}>
            <Textarea id="summaryEn" rows={2} {...form.register("summaryEn")} />
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-medium">Cover image</span>
          {cover ? (
            <>
              <span className="max-w-xs truncate font-mono text-xs">{cover}</span>
              <Button type="button" size="sm" variant="ghost" onClick={() => setCover("")}>
                Remove
              </Button>
            </>
          ) : (
            <ImageUpload label="Upload cover" onUploaded={setCover} />
          )}
        </div>

        <section className="space-y-3 rounded-lg border border-biscuit p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" className="flex gap-2">
              {(["bn", "en"] as const).map((l) => (
                <Button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={lang === l}
                  size="sm"
                  variant={lang === l ? "primary" : "outline"}
                  onClick={() => setLang(l)}
                >
                  {l === "bn" ? "Bengali" : "English"} ({blocks[l].length})
                </Button>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPreview(!preview)}
            >
              {preview ? "Edit" : "Preview"}
            </Button>
          </div>
          <p className="text-xs text-cocoa/70">
            A language left empty shows the other language&apos;s content.
          </p>
          {preview ? (
            <div lang={lang} className="rounded-lg bg-cream p-6">
              {current.length ? (
                <ContentBlocks blocks={current} locale={lang} />
              ) : (
                <p className="text-cocoa/70">Nothing in this language yet.</p>
              )}
            </div>
          ) : (
            <BlockList blocks={current} onChange={setCurrent} lang={lang} />
          )}
        </section>

        {problem ? (
          <p role="alert" className="text-burgundy">
            {problem}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="text-sm">
            {notice}
          </p>
        ) : null}

        <div className="flex flex-wrap items-end gap-3">
          <Button type="submit" variant="outline" disabled={busy}>
            {item ? "Save" : "Save as draft"}
          </Button>
          <Button type="button" disabled={busy} onClick={() => doPublish()}>
            {item?.state === "LIVE" ? "Save and keep live" : "Publish now"}
          </Button>
          {item?.state !== "LIVE" ? (
            <div className="flex items-end gap-2">
              <Field id="when" label="Or publish at (Dhaka time)">
                <Input
                  id="when"
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
              </Field>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !fromDhakaInput(when)}
                onClick={() => doPublish(fromDhakaInput(when) ?? undefined)}
              >
                Schedule
              </Button>
            </div>
          ) : null}
          {item && item.state !== "DRAFT" ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                try {
                  await unpublish(item.id).unwrap();
                  setNotice("Taken down: it is a draft again.");
                } catch (e) {
                  setProblem(apiMessage(e, "Could not take it down"));
                }
              }}
            >
              Take down
            </Button>
          ) : null}
          {item && item.state !== "LIVE" ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                if (!confirm(`Delete "${item.titleEn}"? This cannot be undone.`))
                  return;
                try {
                  await remove(item.id).unwrap();
                  onClose();
                } catch (e) {
                  setProblem(apiMessage(e, "Could not delete"));
                }
              }}
            >
              Delete
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}

const TYPES = Object.keys(BLOCK_LABEL) as BlockType[];

function BlockList({
  blocks,
  onChange,
  lang,
}: {
  blocks: Block[];
  onChange: (b: Block[]) => void;
  lang: "bn" | "en";
}) {
  const [adding, setAdding] = useState<BlockType>("paragraph");
  const set = (i: number, b: Block) =>
    onChange(blocks.map((x, j) => (j === i ? b : x)));
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-biscuit bg-ivory p-3">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-medium">
              {i + 1}. {BLOCK_LABEL[b.type]}
            </span>
            <span className="flex gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Move block ${i + 1} up`}
                disabled={i === 0}
                onClick={() => onChange(move(blocks, i, -1))}
              >
                ↑
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Move block ${i + 1} down`}
                disabled={i === blocks.length - 1}
                onClick={() => onChange(move(blocks, i, 1))}
              >
                ↓
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove block ${i + 1}`}
                onClick={() => onChange(blocks.filter((_, j) => j !== i))}
              >
                ✕
              </Button>
            </span>
          </div>
          <BlockFields block={b} onChange={(nb) => set(i, nb)} lang={lang} n={i} />
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Select
          aria-label="Block type"
          value={adding}
          onChange={(e) => setAdding(e.target.value as BlockType)}
          className="w-auto"
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {BLOCK_LABEL[t]}
            </option>
          ))}
        </Select>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={blocks.length >= 100}
          onClick={() => onChange([...blocks, newBlock(adding)])}
        >
          Add block
        </Button>
      </div>
    </div>
  );
}

function BlockFields({
  block: b,
  onChange,
  lang,
  n,
}: {
  block: Block;
  onChange: (b: Block) => void;
  lang: "bn" | "en";
  n: number;
}) {
  const id = (f: string) => `${lang}-${n}-${f}`;
  switch (b.type) {
    case "heading":
      return (
        <div className="flex gap-2">
          <Input
            aria-label="Heading text"
            lang={lang}
            value={b.text}
            onChange={(e) => onChange({ ...b, text: e.target.value })}
          />
          <Select
            aria-label="Heading size"
            value={String(b.level)}
            onChange={(e) =>
              onChange({ ...b, level: e.target.value === "3" ? 3 : 2 })
            }
            className="w-auto"
          >
            <option value="2">Large</option>
            <option value="3">Small</option>
          </Select>
        </div>
      );
    case "paragraph":
      return (
        <Textarea
          aria-label="Paragraph text"
          lang={lang}
          rows={4}
          value={b.text}
          onChange={(e) => onChange({ ...b, text: e.target.value })}
        />
      );
    case "list":
      return (
        <div className="space-y-2">
          <Textarea
            aria-label="List items, one per line"
            lang={lang}
            rows={4}
            value={b.items.join("\n")}
            onChange={(e) => onChange({ ...b, items: e.target.value.split("\n") })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-cocoa"
              checked={b.ordered}
              onChange={(e) => onChange({ ...b, ordered: e.target.checked })}
            />
            Numbered
          </label>
        </div>
      );
    case "quote":
      return (
        <div className="space-y-2">
          <Textarea
            aria-label="Quote"
            lang={lang}
            rows={2}
            value={b.text}
            onChange={(e) => onChange({ ...b, text: e.target.value })}
          />
          <Input
            aria-label="Who said it (optional)"
            placeholder="Who said it (optional)"
            lang={lang}
            value={b.cite ?? ""}
            onChange={(e) => onChange({ ...b, cite: e.target.value })}
          />
        </div>
      );
    case "image":
      return (
        <div className="space-y-2">
          {b.url ? (
            <p className="truncate font-mono text-xs">{b.url}</p>
          ) : (
            <ImageUpload label="Upload image" onUploaded={(url) => onChange({ ...b, url })} />
          )}
          <Field id={id("alt")} label="Describe the image">
            <Input
              id={id("alt")}
              lang={lang}
              value={b.alt}
              onChange={(e) => onChange({ ...b, alt: e.target.value })}
            />
          </Field>
          <Input
            aria-label="Caption (optional)"
            placeholder="Caption (optional)"
            lang={lang}
            value={b.caption ?? ""}
            onChange={(e) => onChange({ ...b, caption: e.target.value })}
          />
        </div>
      );
    case "link":
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            aria-label="Link text"
            placeholder="Link text"
            lang={lang}
            value={b.label}
            onChange={(e) => onChange({ ...b, label: e.target.value })}
          />
          <Input
            aria-label="Address"
            placeholder="/shop or https://…"
            value={b.href}
            onChange={(e) => onChange({ ...b, href: e.target.value })}
          />
        </div>
      );
    case "faq":
      return (
        <div className="space-y-2">
          <Input
            aria-label="Question"
            placeholder="Question"
            lang={lang}
            value={b.question}
            onChange={(e) => onChange({ ...b, question: e.target.value })}
          />
          <Textarea
            aria-label="Answer"
            placeholder="Answer"
            lang={lang}
            rows={3}
            value={b.answer}
            onChange={(e) => onChange({ ...b, answer: e.target.value })}
          />
        </div>
      );
  }
}
