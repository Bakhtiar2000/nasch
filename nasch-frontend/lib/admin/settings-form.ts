import { openingHoursProblem } from "../opening-hours";
import type { AdminSetting, SettingValue } from "../store/settings-api";

/**
 * Section titles for the key prefixes, in the order the console shows them
 * (most-used first); anything else goes under "Other", last.
 */
export const SECTIONS: Record<string, string> = {
  store: "Store",
  social: "Social & WhatsApp",
  order: "Orders",
  checkout: "Checkout",
  delivery: "Delivery",
  returns: "Returns",
  cartReminder: "Basket reminders",
  segments: "Customer segments",
  referral: "Referrals",
  coco: "Coco (the mascot)",
  auth: "Sign-in and security",
  feature: "Features",
};
const ORDER = [...Object.keys(SECTIONS), "other"];

/** Settings shown under another section than their key prefix says. */
const SECTION_OF: Record<string, string> = {
  // Staff look for the chat button beside the social profiles (D-77).
  "store.whatsappNumber": "social",
  "store.whatsappMessage": "social",
};

const isHttps = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
};

/** A real calendar day, YYYY-MM-DD (the registry checks again). */
const isDay = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/**
 * Settings by section, sections in `SECTIONS` order and settings in the order
 * the server lists them. `key` is stable and URL-safe (the console's `?tab=`).
 */
export function groupSettings(settings: AdminSetting[]) {
  const groups = new Map<string, AdminSetting[]>();
  for (const s of settings) {
    const section = SECTION_OF[s.key] ?? s.key.split(".")[0];
    const key = Object.hasOwn(SECTIONS, section) ? section : "other";
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b))
    .map(([key, items]) => ({
      key,
      title: SECTIONS[key] ?? "Other",
      items,
    }));
}

/**
 * The typed value to send for what was typed, or a message saying why it
 * cannot be saved. Mirrors the registry's bounds; the server checks again.
 */
export function parseSetting(
  s: AdminSetting,
  raw: string | boolean,
): { value: SettingValue } | { problem: string } {
  if (s.type === "boolean") return { value: raw === true || raw === "true" };
  const text = String(raw).trim();
  if (s.type === "text") {
    if (s.maxLength !== undefined && text.length > s.maxLength)
      return { problem: `At most ${s.maxLength} characters` };
    if (text && s.format === "digits") {
      // People type a number as they say it: +880 1711-000000.
      const digits = text.replace(/[\s()+-]/g, "");
      return /^\d{8,15}$/.test(digits)
        ? { value: digits }
        : { problem: "8–15 digits with the country code, e.g. 8801711000000" };
    }
    if (text && s.format === "url" && !isHttps(text))
      return { problem: "A full address starting with https://" };
    if (text && s.format === "date" && !isDay(text))
      return { problem: "A day written YYYY-MM-DD" };
    if (text && s.format === "hours") {
      // Commas are the separator; spaces around them do not matter.
      const tidy = text
        .split(",")
        .map((g) => g.trim().replace(/\s+/g, " "))
        .join(", ");
      const problem = openingHoursProblem(tidy);
      return problem ? { problem } : { value: tidy };
    }
    return { value: text };
  }
  if (!/^-?\d+(\.\d+)?$/.test(text)) return { problem: "Enter a number" };
  const n = Number(text);
  if (s.integer && !Number.isInteger(n))
    return { problem: "Enter a whole number" };
  if (s.min !== undefined && n < s.min) return { problem: `At least ${s.min}` };
  if (s.max !== undefined && n > s.max) return { problem: `At most ${s.max}` };
  return { value: n };
}

/** What the form holds for a setting: a switch's state, or the text typed. */
export type SettingDraft = string | boolean;

export const draftOf = (s: AdminSetting): SettingDraft =>
  s.type === "boolean" ? s.value === true : String(s.value ?? "");

/** Whether the draft differs from what is saved now. */
export const isChanged = (s: AdminSetting, draft: SettingDraft | undefined) =>
  draft !== undefined && draft !== draftOf(s);

/** The default, as staff read it ("On", "30 minutes", "(empty)"). */
export function defaultText(s: AdminSetting): string {
  if (s.type === "boolean") return s.defaultValue === true ? "On" : "Off";
  const v = String(s.defaultValue ?? "");
  if (!v) return "(empty)";
  return s.unit ? `${v} ${s.unit}` : v;
}

/**
 * One save for every changed setting (D-109), or the problems that stop it.
 * A value typed back to its default is sent as `null`, which removes the
 * saved row, so the setting follows the default again.
 */
export function buildSave(
  settings: AdminSetting[],
  drafts: Record<string, SettingDraft>,
):
  | { values: Record<string, SettingValue | null> }
  | { problems: Record<string, string> } {
  const values: Record<string, SettingValue | null> = {};
  const problems: Record<string, string> = {};
  for (const s of settings) {
    const d = drafts[s.key];
    if (!isChanged(s, d) || d === undefined) continue;
    const parsed = parseSetting(s, d);
    if ("problem" in parsed) problems[s.key] = parsed.problem;
    else
      values[s.key] =
        parsed.value === s.defaultValue && s.source === "saved"
          ? null
          : parsed.value;
  }
  return Object.keys(problems).length ? { problems } : { values };
}

/** A setting matches a search by its label, description or key. */
export function matchesSearch(s: AdminSetting, q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${s.label} ${s.description} ${s.key}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}
