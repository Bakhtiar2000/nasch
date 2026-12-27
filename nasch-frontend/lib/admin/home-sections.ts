import { z } from "zod";
import { hrefOk } from "./content";

/**
 * The console's homepage section forms (D-81). The API serves each section
 * type's fields (GET admin/home-sections/types); the form is drawn from that
 * list and checked here with a Zod schema built from the same list, so a
 * problem shows beside its field before anything is sent. The API checks it
 * all again: business rules live there.
 */

interface Base {
  key: string;
  label: string;
  help?: string;
  when?: { key: string; is: string[] };
}
export type Field = Base &
  (
    | { kind: "text"; max: number; required?: boolean }
    | { kind: "textarea"; max: number; required?: boolean }
    | { kind: "image"; required?: boolean }
    | { kind: "href"; required?: boolean }
    | { kind: "collection"; required?: boolean }
    | {
        kind: "select";
        options: { value: string; label: string }[];
        default: string;
      }
    | { kind: "number"; min: number; max: number; default: number }
    | { kind: "toggle"; default: boolean }
    | { kind: "rich"; max: number }
    | { kind: "list"; of: Field[]; max: number; itemLabel: string }
  );

export interface SectionTypeDef {
  type: string;
  label: string;
  group: string;
  description: string;
  single?: boolean;
  fields: Field[];
}

export type Values = Record<string, unknown>;

const isObj = (v: unknown): v is Values =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** The form's starting values: what is saved, else blanks and defaults. */
export function formValues(fields: Field[], saved: unknown): Values {
  const s = isObj(saved) ? saved : {};
  const out: Values = {};
  for (const f of fields) {
    const v = s[f.key];
    switch (f.kind) {
      case "select":
        out[f.key] = typeof v === "string" ? v : f.default;
        break;
      case "number":
        out[f.key] = typeof v === "number" ? v : f.default;
        break;
      case "toggle":
        out[f.key] = typeof v === "boolean" ? v : f.default;
        break;
      case "rich":
        out[f.key] = Array.isArray(v) ? v : [];
        break;
      case "list":
        out[f.key] = Array.isArray(v) ? v.map((x) => formValues(f.of, x)) : [];
        break;
      default:
        out[f.key] = typeof v === "string" ? v : "";
    }
  }
  return out;
}

/** A new, empty row for a list field. */
export const emptyRow = (f: Field & { kind: "list" }) => formValues(f.of, {});

/** Whether a field shows, given the other values (`when`). */
export function visible(f: Field, values: Values): boolean {
  return !f.when || f.when.is.includes(String(values[f.when.key]));
}

const FILL = "Fill this in";

function fieldSchema(f: Field): z.ZodType {
  switch (f.kind) {
    case "text":
    case "textarea": {
      const s = z.string().trim().max(f.max, `At most ${f.max} characters`);
      return f.required ? s.min(1, FILL) : s;
    }
    case "image":
      return f.required ? z.string().min(1, "Upload a picture") : z.string();
    case "collection":
      return z.string();
    case "href":
      return z
        .string()
        .trim()
        .refine(
          (v) => !v || hrefOk(v),
          "A page of the shop (/shop) or an https address",
        )
        .refine((v) => !f.required || !!v, FILL);
    case "select":
      return z.enum(f.options.map((o) => o.value) as [string, ...string[]], {
        message: "Choose one",
      });
    case "number":
      return z
        .number({ message: `A whole number from ${f.min} to ${f.max}` })
        .int(`A whole number from ${f.min} to ${f.max}`)
        .min(f.min, `At least ${f.min}`)
        .max(f.max, `At most ${f.max}`);
    case "toggle":
      return z.boolean();
    case "rich":
      return z.array(z.unknown());
    case "list":
      return z.array(objectSchema(f.of)).max(f.max, `At most ${f.max}`);
  }
}

function objectSchema(fields: Field[]) {
  const shape: Record<string, z.ZodType> = {};
  for (const f of fields) shape[f.key] = fieldSchema(f);
  return z.object(shape).superRefine((v: Values, ctx) => {
    // A link needs both its words and its address.
    for (const f of fields) {
      const m = /^(link\d*)Label$/.exec(f.key);
      if (!m || !fields.some((g) => g.key === `${m[1]}Href`)) continue;
      const label = String(v[f.key] ?? "").trim();
      const href = String(v[`${m[1]}Href`] ?? "").trim();
      if (label && !href)
        ctx.addIssue({
          code: "custom",
          path: [`${m[1]}Href`],
          message: "Add the address for the link",
        });
      if (href && !label)
        ctx.addIssue({
          code: "custom",
          path: [f.key],
          message: "Add the words for the link",
        });
    }
  });
}

/**
 * Problems by field path ("tiles.1.title"), the first one for each. The
 * section type's own rule is checked directly, so it shows even when another
 * field is wrong too.
 */
export function problems(def: SectionTypeDef, values: Values) {
  const r = objectSchema(def.fields).safeParse(values);
  const out: Record<string, string> = {};
  if (!r.success)
    for (const i of r.error.issues) out[i.path.join(".")] ??= i.message;
  if (
    def.type === "products" &&
    values.source === "collection" &&
    !values.collection
  )
    out.collection ??= "Choose which collection to show";
  return out;
}

/** What is sent: blanks left out (the shop then shows its own words). */
export function toSettings(fields: Field[], values: Values): Values {
  const out: Values = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.kind === "list")
      out[f.key] = Array.isArray(v)
        ? v.map((row) => toSettings(f.of, isObj(row) ? row : {}))
        : [];
    else if (f.kind === "rich") {
      if (Array.isArray(v) && v.length) out[f.key] = v;
    } else if (typeof v === "string") {
      if (v.trim()) out[f.key] = v.trim();
    } else if (v !== undefined) out[f.key] = v;
  }
  return out;
}

/** A line for the list: the section's own title, or what it shows. */
export function sectionSummary(
  def: SectionTypeDef | undefined,
  settings: unknown,
): string {
  const s = isObj(settings) ? settings : {};
  const title = typeof s.title === "string" ? s.title : null;
  if (title) return title;
  if (!def) return "";
  const parts: string[] = [];
  for (const f of def.fields) {
    if (f.kind === "select" && (f.key === "source" || f.key === "layout")) {
      const o = f.options.find((x) => x.value === (s[f.key] ?? f.default));
      if (o) parts.push(o.label);
    }
    if (
      f.kind === "list" &&
      Array.isArray(s[f.key]) &&
      (s[f.key] as unknown[]).length
    )
      parts.push(
        `${(s[f.key] as unknown[]).length} × ${f.itemLabel.toLowerCase()}`,
      );
  }
  if (typeof s.collection === "string") parts.push(s.collection);
  return parts.join(" · ");
}

/** `values` with the value at `path` replaced; nothing else is copied more than needed. */
export function setIn(
  values: Values,
  path: (string | number)[],
  v: unknown,
): Values {
  const [head, ...rest] = path;
  if (head === undefined) return values;
  const here = (values as Record<string | number, unknown>)[head];
  const next = rest.length
    ? Array.isArray(here)
      ? here.map((x, i) =>
          i === rest[0]
            ? rest.length === 1
              ? v
              : setIn(isObj(x) ? x : {}, rest.slice(1), v)
            : x,
        )
      : setIn(isObj(here) ? here : {}, rest, v)
    : v;
  return { ...values, [head]: next };
}
