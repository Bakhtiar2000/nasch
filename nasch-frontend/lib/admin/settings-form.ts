import { openingHoursProblem } from "../opening-hours";
import type { AdminSetting, SettingValue } from "../store/settings-api";

/** Section titles for the key prefixes; anything else goes under "Other". */
export const SECTIONS: Record<string, string> = {
  store: "Store",
  order: "Orders",
  checkout: "Checkout",
  delivery: "Delivery",
  returns: "Returns",
  cartReminder: "Basket reminders",
  segments: "Customer segments",
  auth: "Sign-in and security",
  feature: "Features",
  social: "Social media",
};

const isHttps = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
};

export function groupSettings(settings: AdminSetting[]) {
  const groups = new Map<string, AdminSetting[]>();
  for (const s of settings) {
    const prefix = s.key.split(".")[0];
    const title = SECTIONS[prefix] ?? "Other";
    groups.set(title, [...(groups.get(title) ?? []), s]);
  }
  return [...groups.entries()].map(([title, items]) => ({ title, items }));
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
