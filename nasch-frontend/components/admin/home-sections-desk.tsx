"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { ImageUpload } from "@/components/admin/image-upload";
import { ProductImage } from "@/components/catalogue/product-image";
import { RichEditor } from "@/components/rich-text/rich-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field as FieldBox } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { move } from "@/lib/admin/content";
import {
  emptyRow,
  formValues,
  problems,
  sectionSummary,
  setIn,
  toSettings,
  visible,
  type Field,
  type SectionTypeDef,
  type Values,
} from "@/lib/admin/home-sections";
import type { RichDoc } from "@/lib/rich-text";
import { useAdminCollectionsQuery } from "@/lib/store/admin-api";
import { apiMessage } from "@/lib/store/base-api";
import {
  useDeleteHomeSectionMutation,
  useHomeSectionsQuery,
  useHomeSectionTypesQuery,
  useSaveHomeSectionMutation,
  useSaveHomeSectionsMutation,
  type HomeSection,
} from "@/lib/store/content-api";
import { Loading } from "@/components/ui/loading";
import { useLeaveGuard } from "@/lib/use-leave-guard";
import { confirmAction } from "@/lib/confirm";

type Msg = { ok: boolean; text: string } | null;
type Editing = { def: SectionTypeDef; section: HomeSection | null };

/**
 * Content → Homepage → Sections (D-81): every section of the homepage in
 * order. Add one from the list of types, switch it on or off, move it, edit
 * its words, pictures and design. Forms are drawn from the types the API
 * serves, so a new type needs no new screen.
 */
export function HomeSectionsDesk() {
  const types = useHomeSectionTypesQuery();
  const q = useHomeSectionsQuery();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [picking, setPicking] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  if (q.isLoading || types.isLoading) return <Loading />;
  if (q.isError || types.isError || !q.data || !types.data)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(q.error ?? types.error, "Could not load the homepage")}
      </p>
    );
  const defs = new Map(types.data.map((d) => [d.type, d]));

  if (editing)
    return (
      <SectionEditor
        key={editing.section?.id ?? editing.def.type}
        def={editing.def}
        section={editing.section}
        onDone={() => {
          setEditing(null);
          setMsg(null);
        }}
      />
    );

  return (
    <section aria-labelledby="sections" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="sections" className="text-xl font-semibold">
            Sections
          </h2>
          <p className="text-sm text-cocoa/70">
            Top to bottom as the shop shows them. A section with nothing to show
            (no products, no quotes yet) stays hidden on the shop.
          </p>
        </div>
        <Button
          size="sm"
          variant={picking ? "outline" : "primary"}
          aria-expanded={picking}
          onClick={() => setPicking(!picking)}
        >
          {picking ? (
            <X aria-hidden className="size-4" />
          ) : (
            <Plus aria-hidden className="size-4" />
          )}
          {picking ? "Close the list" : "Add a section"}
        </Button>
      </div>
      {picking ? (
        <Picker
          defs={types.data}
          taken={new Set(q.data.map((s) => s.type))}
          onPick={(def) => {
            setPicking(false);
            setEditing({ def, section: null });
          }}
        />
      ) : null}
      <SectionList
        key={JSON.stringify(q.data)}
        initial={q.data}
        defs={defs}
        msg={msg}
        setMsg={setMsg}
        onEdit={(s) => {
          const def = defs.get(s.type);
          if (def) setEditing({ def, section: s });
        }}
      />
    </section>
  );
}

function Picker({
  defs,
  taken,
  onPick,
}: {
  defs: SectionTypeDef[];
  taken: Set<string>;
  onPick: (d: SectionTypeDef) => void;
}) {
  const groups = [...new Set(defs.map((d) => d.group))];
  return (
    <div className="space-y-5 rounded-lg border border-biscuit bg-ivory p-4">
      {groups.map((g) => (
        <div key={g}>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-cocoa/70">
            {g}
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {defs
              .filter((d) => d.group === g)
              .map((d) => {
                const full = !!d.single && taken.has(d.type);
                return (
                  <li key={d.type}>
                    <button
                      type="button"
                      disabled={full}
                      onClick={() => onPick(d)}
                      className="h-full w-full rounded-lg border border-biscuit bg-cream/40 p-3 text-left transition-colors hover:border-cocoa/40 hover:bg-cream focus-visible:outline-2 focus-visible:outline-burgundy disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="block font-medium">{d.label}</span>
                      <span className="mt-1 block text-sm text-cocoa/75">
                        {full
                          ? "Already on the page: edit that one."
                          : d.description}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function SectionList({
  initial,
  defs,
  msg,
  setMsg,
  onEdit,
}: {
  initial: HomeSection[];
  defs: Map<string, SectionTypeDef>;
  msg: Msg;
  setMsg: (m: Msg) => void;
  onEdit: (s: HomeSection) => void;
}) {
  const [list, setList] = useState(initial);
  const [save, saving] = useSaveHomeSectionsMutation();
  const [remove, removing] = useDeleteHomeSectionMutation();
  const changed =
    JSON.stringify(list.map((s) => [s.id, s.isActive])) !==
    JSON.stringify(initial.map((s) => [s.id, s.isActive]));
  const wait = changed ? "Save or undo the order first" : undefined;
  if (!list.length)
    return (
      <p className="text-sm text-cocoa/80">
        No sections yet: the homepage is empty. Add one above.
      </p>
    );
  return (
    <div className="space-y-3">
      <ol className="divide-y divide-biscuit rounded-lg border border-biscuit">
        {list.map((s, i) => {
          const def = defs.get(s.type);
          const name = def?.label ?? s.type;
          return (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm"
            >
              <span className="w-6 text-right tabular-nums text-cocoa/60">
                {i + 1}
              </span>
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-cocoa"
                  checked={s.isActive}
                  aria-label={`Show ${name} on the homepage`}
                  onChange={(e) =>
                    setList(
                      list.map((x) =>
                        x.id === s.id
                          ? { ...x, isActive: e.target.checked }
                          : x,
                      ),
                    )
                  }
                />
                <span
                  className={s.isActive ? "min-w-0" : "min-w-0 text-cocoa/50"}
                >
                  <span className="font-medium">{name}</span>
                  <span className="block truncate text-cocoa/70">
                    {sectionSummary(def, s.settings) || "Standard words"}
                  </span>
                </span>
              </label>
              <Badge tone={s.isActive ? "good" : "neutral"}>
                {s.isActive ? "Showing" : "Hidden"}
              </Badge>
              <div className="flex items-center">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Move ${name} (${i + 1}) up`}
                  disabled={i === 0}
                  onClick={() => setList(move(list, i, -1))}
                >
                  <ArrowUp aria-hidden className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Move ${name} (${i + 1}) down`}
                  disabled={i === list.length - 1}
                  onClick={() => setList(move(list, i, 1))}
                >
                  <ArrowDown aria-hidden className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Edit ${name} (${i + 1})`}
                  title={wait}
                  disabled={changed || !def}
                  onClick={() => onEdit(s)}
                >
                  <Pencil aria-hidden className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${name} (${i + 1})`}
                  title={wait}
                  disabled={changed || removing.isLoading}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: `Delete the section "${name}"?`,
                      body: "It comes off the home page at once, with its settings. To hide it for a while instead, switch it off.",
                      confirmLabel: "Delete section",
                      tone: "danger",
                    });
                    if (!ok) return;
                    setMsg(null);
                    try {
                      await remove(s.id).unwrap();
                      setMsg(null);
                    } catch {
                      // The notice says why (D-110).
                    }
                  }}
                >
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={!changed || saving.isLoading}
          onClick={async () => {
            setMsg(null);
            try {
              await save(
                list.map((s) => ({ id: s.id, isActive: s.isActive })),
              ).unwrap();
              setMsg(null);
            } catch {
              // The notice says why (D-110).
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
    </div>
  );
}

function SectionEditor({
  def,
  section,
  onDone,
}: {
  def: SectionTypeDef;
  section: HomeSection | null;
  onDone: () => void;
}) {
  const [values, setValues] = useState<Values>(() =>
    formValues(def.fields, section?.settings),
  );
  const [active, setActive] = useState(section?.isActive ?? true);
  // What the editor opened with: leaving with anything else asks first (D-109).
  const [initial] = useState(() => ({ values, active }));
  useLeaveGuard(values !== initial.values || active !== initial.active);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [save, s] = useSaveHomeSectionMutation();
  const set = (path: (string | number)[], v: unknown) =>
    setValues((prev) => setIn(prev, path, v));

  return (
    <form
      noValidate
      aria-labelledby="section-form-title"
      className="space-y-6 rounded-lg border border-biscuit p-4 sm:p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setProblem(null);
        const p = problems(def, values);
        setErrors(p);
        if (Object.keys(p).length) {
          setProblem("Some fields need attention (marked below).");
          // Take the editor to the first one, once it is marked.
          const form = e.currentTarget;
          requestAnimationFrame(() =>
            form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
          );
          return;
        }
        try {
          await save({
            id: section?.id,
            type: def.type,
            settings: toSettings(def.fields, values),
            isActive: active,
          }).unwrap();
          onDone();
        } catch {
          // The notice says why (D-110).
        }
      }}
    >
      <div>
        <h2 id="section-form-title" className="text-xl font-semibold">
          {section ? `Edit: ${def.label}` : `New: ${def.label}`}
        </h2>
        <p className="mt-1 text-sm text-cocoa/75">{def.description}</p>
      </div>
      <Fields
        fields={def.fields}
        values={values}
        path={[]}
        errors={errors}
        set={set}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-cocoa"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
        Show on the homepage
      </label>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      <div className="flex gap-3">
        <Button type="submit" disabled={s.isLoading} loading={s.isLoading}>
          {"Save section"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => onDone()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

type SetFn = (path: (string | number)[], v: unknown) => void;

function Fields({
  fields,
  values,
  path,
  errors,
  set,
}: {
  fields: Field[];
  values: Values;
  path: (string | number)[];
  errors: Record<string, string>;
  set: SetFn;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {fields
        .filter((f) => visible(f, values))
        .map((f) => (
          <div
            key={f.key}
            className={
              f.kind === "list" ||
              f.kind === "rich" ||
              f.kind === "textarea" ||
              f.kind === "image"
                ? "sm:col-span-2"
                : undefined
            }
          >
            <Control
              f={f}
              value={values[f.key]}
              path={[...path, f.key]}
              errors={errors}
              set={set}
            />
          </div>
        ))}
    </div>
  );
}

function Control({
  f,
  value,
  path,
  errors,
  set,
}: {
  f: Field;
  value: unknown;
  path: (string | number)[];
  errors: Record<string, string>;
  set: SetFn;
}) {
  const id = `f-${useId().replace(/\W/g, "")}`;
  const error = errors[path.join(".")];
  const described = error ? `${id}-error` : f.help ? `${id}-hint` : undefined;
  const str = typeof value === "string" ? value : "";
  const common = {
    id,
    "aria-invalid": !!error || undefined,
    "aria-describedby": described,
  };
  switch (f.kind) {
    case "text":
    case "href":
      return (
        <FieldBox id={id} label={f.label} error={error} hint={f.help}>
          <Input
            {...common}
            value={str}
            maxLength={f.kind === "text" ? f.max : 1000}
            placeholder={f.kind === "href" ? "/shop" : undefined}
            onChange={(e) => set(path, e.target.value)}
          />
        </FieldBox>
      );
    case "textarea":
      return (
        <FieldBox id={id} label={f.label} error={error} hint={f.help}>
          <Textarea
            {...common}
            rows={4}
            value={str}
            maxLength={f.max}
            onChange={(e) => set(path, e.target.value)}
          />
        </FieldBox>
      );
    case "number":
      return (
        <FieldBox id={id} label={f.label} error={error} hint={f.help}>
          <Input
            {...common}
            type="number"
            inputMode="numeric"
            min={f.min}
            max={f.max}
            value={
              typeof value === "number" && !Number.isNaN(value) ? value : ""
            }
            onChange={(e) =>
              set(
                path,
                e.target.value === "" ? Number.NaN : Number(e.target.value),
              )
            }
          />
        </FieldBox>
      );
    case "select":
      return (
        <FieldBox id={id} label={f.label} error={error} hint={f.help}>
          <Select
            {...common}
            value={str}
            onChange={(e) => set(path, e.target.value)}
          >
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FieldBox>
      );
    case "toggle":
      return (
        <label className="flex items-center gap-2 pt-7 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-cocoa"
            checked={value === true}
            onChange={(e) => set(path, e.target.checked)}
          />
          {f.label}
        </label>
      );
    case "collection":
      return (
        <CollectionPick
          id={id}
          label={f.label}
          value={str}
          error={error}
          common={common}
          onChange={(v) => set(path, v)}
        />
      );
    case "image":
      return (
        <div className="space-y-2">
          <p className="text-sm font-medium">{f.label}</p>
          <div className="flex flex-wrap items-center gap-4">
            {str ? (
              <ProductImage
                src={str}
                alt=""
                sizes="160px"
                className="w-40 rounded-lg"
              />
            ) : (
              <span className="flex size-24 items-center justify-center rounded-lg border border-dashed border-biscuit text-xs text-cocoa/60">
                No picture
              </span>
            )}
            <div className="space-y-2">
              <ImageUpload
                label={str ? "Change picture" : "Upload a picture"}
                onUploaded={(url) => set(path, url)}
              />
              {str ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => set(path, "")}
                >
                  Remove picture
                </Button>
              ) : null}
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-burgundy">
              {error}
            </p>
          ) : f.help ? (
            <p className="text-sm text-cocoa/70">{f.help}</p>
          ) : null}
        </div>
      );
    case "rich":
      return (
        <RichEditor
          label={f.label}
          value={Array.isArray(value) ? (value as RichDoc) : []}
          onChange={(doc) => set(path, doc)}
          maxChars={f.max}
          minRows={5}
        />
      );
    case "list": {
      const rows = Array.isArray(value) ? (value as Values[]) : [];
      return (
        <fieldset className="space-y-3 rounded-lg border border-biscuit p-3 sm:p-4">
          <legend className="px-1 text-sm font-medium">
            {f.label}{" "}
            <span className="font-normal text-cocoa/60">
              ({rows.length} of at most {f.max})
            </span>
          </legend>
          {error ? (
            <p role="alert" className="text-sm text-burgundy">
              {error}
            </p>
          ) : null}
          {rows.map((row, i) => (
            <div key={i} className="space-y-3 rounded-md bg-cream/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {f.itemLabel} {i + 1}
                </h3>
                <div className="flex">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${f.itemLabel.toLowerCase()} ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => set(path, move(rows, i, -1))}
                  >
                    <ArrowUp aria-hidden className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${f.itemLabel.toLowerCase()} ${i + 1} down`}
                    disabled={i === rows.length - 1}
                    onClick={() => set(path, move(rows, i, 1))}
                  >
                    <ArrowDown aria-hidden className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${f.itemLabel.toLowerCase()} ${i + 1}`}
                    onClick={() =>
                      set(
                        path,
                        rows.filter((_, k) => k !== i),
                      )
                    }
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </Button>
                </div>
              </div>
              <Fields
                fields={f.of}
                values={row}
                path={[...path, i]}
                errors={errors}
                set={set}
              />
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={rows.length >= f.max}
            onClick={() => set(path, [...rows, emptyRow(f)])}
          >
            <Plus aria-hidden className="size-4" />
            Add {f.itemLabel.toLowerCase()}
          </Button>
        </fieldset>
      );
    }
  }
}

function CollectionPick({
  id,
  label,
  value,
  error,
  common,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  common: Record<string, unknown>;
  onChange: (v: string) => void;
}) {
  const q = useAdminCollectionsQuery();
  const list = q.data ?? [];
  return (
    <FieldBox
      id={id}
      label={label}
      error={error}
      hint={q.isError ? "Could not load the collections" : undefined}
    >
      <Select
        {...common}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Choose a collection…</option>
        {list.map((c) => (
          <option key={c.id} value={c.slug}>
            {c.translations.find((x) => x.locale === "en")?.name ??
              c.translations[0]?.name ??
              c.slug}
            {c.live ? "" : " (not live)"}
          </option>
        ))}
        {value && !list.some((c) => c.slug === value) ? (
          <option value={value}>{value}</option>
        ) : null}
      </Select>
    </FieldBox>
  );
}
