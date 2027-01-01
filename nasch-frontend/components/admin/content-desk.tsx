"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ContentBlocks } from "@/components/content/blocks";
import { ImageUpload } from "@/components/admin/image-upload";
import { SeoPanel } from "@/components/admin/seo-panel";
import { RichEditor } from "@/components/rich-text/rich-editor";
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
  RICH_BLOCK_MAX_CHARS,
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
import { Loading } from "@/components/ui/loading";
import { useLeaveGuard } from "@/lib/use-leave-guard";
import { confirmAction } from "@/lib/confirm";
import { shownByNotice } from "@/lib/store/notices";

type Kind = "PAGE" | "POST";
const KIND_LABEL: Record<Kind, string> = {
  PAGE: "Pages",
  POST: "Journal posts",
};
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
      <div role="group" aria-label="Show" className="flex gap-2">
        {(["PAGE", "POST"] as const).map((k) => (
          <Button
            key={k}
            aria-pressed={kind === k}
            size="sm"
            variant={kind === k ? "primary" : "outline"}
            onClick={() => setKind(k)}
          >
            {KIND_LABEL[k]}
          </Button>
        ))}
      </div>
      {list.isLoading ? (
        <Loading />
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
        <div className="overflow-x-auto">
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
        </div>
      )}
    </div>
  );
}

function StateBadge({
  item,
}: {
  item: Pick<ContentItem, "state" | "publishAt">;
}) {
  return (
    <Badge>
      {STATE_LABEL[item.state]}
      {item.state === "SCHEDULED" && item.publishAt
        ? ` · ${formatDhakaDateTime(item.publishAt)}`
        : ""}
    </Badge>
  );
}

function Row({ item, onEdit }: { item: ContentItem; onEdit: () => void }) {
  return (
    <tr className="border-b border-biscuit/60">
      <td className="py-2">
        <button
          type="button"
          onClick={onEdit}
          className="font-medium hover:underline"
        >
          {item.titleEn}
        </button>
      </td>
      <td className="py-2 font-mono text-xs">{path(item.kind, item.slug)}</td>
      <td className="py-2">
        <StateBadge item={item} />
        {item.showInFooter ? (
          <span className="ml-2 text-xs text-cocoa/70">in footer</span>
        ) : null}
      </td>
      <td className="py-2 text-cocoa/70">
        {formatDhakaDateTime(item.updatedAt)}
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
  if (id && one.isLoading) return <Loading />;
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
      titleEn: item?.titleEn ?? "",
      summaryEn: item?.summaryEn ?? "",
      coverUrl: item?.coverUrl ?? "",
      showInFooter: item?.showInFooter ?? false,
      noindex: item?.noindex ?? false,
    },
  });
  const [blocks, setBlocks] = useState<Block[]>(item?.blocksEn ?? []);
  const [preview, setPreview] = useState(false);
  const [when, setWhen] = useState(toDhakaInput(item?.publishAt));
  const [problem, setProblem] = useState<string | null>(null);
  const [cover, setCover] = useState(item?.coverUrl ?? "");
  // The last saved state: leaving with changes since then asks first (D-109).
  const [base, setBase] = useState(() => ({ blocks, cover, when }));
  useLeaveGuard(
    form.formState.isDirty ||
      blocks !== base.blocks ||
      cover !== base.cover ||
      when !== base.when,
  );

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
  const [title, summary, noindex] = useWatch({
    control: form.control,
    name: ["titleEn", "summaryEn", "noindex"],
  });

  /** Saves the form; returns the id, or null when something is wrong. */
  const save = async (): Promise<string | null> => {
    setProblem(null);
    let values: ContentValues | null = null;
    await form.handleSubmit((v) => {
      values = v;
    })();
    if (!values) return null;
    const bp = blocksProblem(blocks);
    if (bp) {
      setProblem(bp);
      return null;
    }
    const body = toContentBody(
      { ...(values as ContentValues), coverUrl: cover },
      blocks,
    );
    try {
      if (item) {
        await update({ id: item.id, body }).unwrap();
        form.reset(values as ContentValues);
        setBase({ blocks, cover, when });
        return item.id;
      }
      const created = await create({ ...body, kind }).unwrap();
      onCreated(created.id);
      return created.id;
    } catch {
      return null; // the notice says why (D-110)
    }
  };

  const doPublish = async (at?: string) => {
    const id = await save();
    if (!id) return;
    // The API's notice says when the shop shows it (D-110).
    await publish({ id, publishAt: at }).unwrap().catch(shownByNotice);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onClose}
            className="text-sm hover:underline"
          >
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
          await save();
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
          <Field id="titleEn" label="Title" error={errors.titleEn?.message}>
            <Input id="titleEn" {...form.register("titleEn")} />
          </Field>
          <Field
            id="summaryEn"
            label="Summary"
            hint="Search results and link previews"
            error={errors.summaryEn?.message}
          >
            <Textarea id="summaryEn" rows={2} {...form.register("summaryEn")} />
          </Field>
        </div>

        <SeoPanel
          id="content-seo"
          title={title}
          description={summary}
          path={item ? path(kind, item.slug) : null}
          imageUrl={cover || null}
          noindex={noindex}
          onNoindexChange={(v) =>
            form.setValue("noindex", v, { shouldDirty: true })
          }
        />

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-medium">Cover image</span>
          {cover ? (
            <>
              <span className="max-w-xs truncate font-mono text-xs">
                {cover}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setCover("")}
              >
                Remove
              </Button>
            </>
          ) : (
            <ImageUpload label="Upload cover" onUploaded={setCover} />
          )}
        </div>

        <section className="space-y-3 rounded-lg border border-biscuit p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium">Content ({blocks.length})</h3>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPreview(!preview)}
            >
              {preview ? "Edit" : "Preview"}
            </Button>
          </div>
          {preview ? (
            <div className="rounded-lg bg-cream p-6">
              {blocks.length ? (
                <ContentBlocks blocks={blocks} />
              ) : (
                <p className="text-cocoa/70">Nothing here yet.</p>
              )}
            </div>
          ) : (
            <BlockList blocks={blocks} onChange={setBlocks} />
          )}
        </section>

        {problem ? (
          <p role="alert" className="text-burgundy">
            {problem}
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
                } catch {
                  // The notice says why (D-110).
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
                const ok = await confirmAction({
                  title: `Delete "${item.titleEn}"?`,
                  body: "It comes off the site at once and cannot be restored. Links to it will show “page not found” unless you add a redirect.",
                  confirmLabel: "Delete",
                  tone: "danger",
                });
                if (!ok) return;
                try {
                  await remove(item.id).unwrap();
                  onClose();
                } catch {
                  // The notice says why (D-110).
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
}: {
  blocks: Block[];
  onChange: (b: Block[]) => void;
}) {
  const [adding, setAdding] = useState<BlockType>("rich");
  // Stable keys that move with their block: rich-text editors are
  // uncontrolled and must not swap places when blocks are reordered.
  const [keys, setKeys] = useState(() => ({
    list: blocks.map((_, i) => i),
    next: blocks.length,
  }));
  // Every change goes through here, so the keys follow the blocks.
  const change = (next: Block[], list: number[], fresh = 0) => {
    setKeys((k) => ({ list, next: k.next + fresh }));
    onChange(next);
  };
  // Negative fallbacks never collide with the counter.
  const keyOf = (i: number) => keys.list[i] ?? -1 - i;
  const set = (i: number, b: Block) =>
    change(
      blocks.map((x, j) => (j === i ? b : x)),
      keys.list,
    );
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => (
        <div
          key={keyOf(i)}
          className="space-y-2 rounded-lg border border-biscuit bg-ivory p-3"
        >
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
                onClick={() =>
                  change(move(blocks, i, -1), move(keys.list, i, -1))
                }
              >
                ↑
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Move block ${i + 1} down`}
                disabled={i === blocks.length - 1}
                onClick={() =>
                  change(move(blocks, i, 1), move(keys.list, i, 1))
                }
              >
                ↓
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove block ${i + 1}`}
                onClick={() =>
                  change(
                    blocks.filter((_, j) => j !== i),
                    keys.list.filter((_, j) => j !== i),
                  )
                }
              >
                ✕
              </Button>
            </span>
          </div>
          <BlockFields block={b} onChange={(nb) => set(i, nb)} n={i} />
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
          onClick={() =>
            change([...blocks, newBlock(adding)], [...keys.list, keys.next], 1)
          }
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
  n,
}: {
  block: Block;
  onChange: (b: Block) => void;
  n: number;
}) {
  const id = (f: string) => `b-${n}-${f}`;
  switch (b.type) {
    case "rich":
      return (
        <RichEditor
          label="Text"
          value={b.doc}
          onChange={(doc) => onChange({ ...b, doc })}
          maxChars={RICH_BLOCK_MAX_CHARS}
          hint="Headings, lists, links, colours and more. Pasted text keeps only this formatting."
        />
      );
    case "heading":
      return (
        <div className="flex gap-2">
          <Input
            aria-label="Heading text"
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
            rows={4}
            value={b.items.join("\n")}
            onChange={(e) =>
              onChange({ ...b, items: e.target.value.split("\n") })
            }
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
            rows={2}
            value={b.text}
            onChange={(e) => onChange({ ...b, text: e.target.value })}
          />
          <Input
            aria-label="Who said it (optional)"
            placeholder="Who said it (optional)"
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
            <ImageUpload
              label="Upload image"
              onUploaded={(url) => onChange({ ...b, url })}
            />
          )}
          <Field id={id("alt")} label="Describe the image">
            <Input
              id={id("alt")}
              value={b.alt}
              onChange={(e) => onChange({ ...b, alt: e.target.value })}
            />
          </Field>
          <Input
            aria-label="Caption (optional)"
            placeholder="Caption (optional)"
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
            value={b.question}
            onChange={(e) => onChange({ ...b, question: e.target.value })}
          />
          <Textarea
            aria-label="Answer"
            placeholder="Answer"
            rows={3}
            value={b.answer}
            onChange={(e) => onChange({ ...b, answer: e.target.value })}
          />
        </div>
      );
  }
}
