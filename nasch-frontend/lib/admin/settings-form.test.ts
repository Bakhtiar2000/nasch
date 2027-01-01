import { describe, expect, it } from "vitest";
import type { AdminSetting } from "../store/settings-api";
import {
  buildSave,
  defaultText,
  groupSettings,
  isChanged,
  matchesSearch,
  parseSetting,
} from "./settings-form";

const num: AdminSetting = {
  key: "cartReminder.firstAfterHours",
  type: "number",
  label: "First reminder after",
  description: "",
  isPublic: false,
  unit: "hours",
  integer: true,
  min: 1,
  max: 72,
  value: 3,
  defaultValue: 3,
  source: "default",
  enabledOnServer: true,
};

describe("parseSetting", () => {
  it("checks numbers against the registry bounds", () => {
    expect(parseSetting(num, "5")).toEqual({ value: 5 });
    expect(parseSetting(num, "0")).toEqual({ problem: "At least 1" });
    expect(parseSetting(num, "100")).toEqual({ problem: "At most 72" });
    expect(parseSetting(num, "2.5")).toEqual({
      problem: "Enter a whole number",
    });
    expect(parseSetting(num, "abc")).toEqual({ problem: "Enter a number" });
  });
  it("reads booleans and text", () => {
    expect(parseSetting({ ...num, type: "boolean" }, true)).toEqual({
      value: true,
    });
    expect(
      parseSetting({ ...num, type: "text", maxLength: 3 }, "abcd"),
    ).toEqual({ problem: "At most 3 characters" });
  });
  it("checks a WhatsApp number and a profile address (D-77)", () => {
    const phone = {
      ...num,
      type: "text" as const,
      maxLength: 20,
      format: "digits" as const,
    };
    expect(parseSetting(phone, "+880 1711-000000")).toEqual({
      value: "8801711000000",
    });
    expect(parseSetting(phone, "01711")).toHaveProperty("problem");
    expect(parseSetting(phone, "")).toEqual({ value: "" });
    const url = {
      ...num,
      type: "text" as const,
      maxLength: 200,
      format: "url" as const,
    };
    expect(parseSetting(url, "https://facebook.com/nasch")).toEqual({
      value: "https://facebook.com/nasch",
    });
    expect(parseSetting(url, "facebook.com/nasch")).toHaveProperty("problem");
    expect(parseSetting(url, "http://facebook.com/nasch")).toHaveProperty(
      "problem",
    );
  });

  it("tidies opening hours and refuses ones it cannot read (D-87)", () => {
    const hours = {
      ...num,
      type: "text" as const,
      maxLength: 200,
      format: "hours" as const,
    };
    expect(parseSetting(hours, "Sa-Th  10:00-21:00 ,Fr 15:00-21:00")).toEqual({
      value: "Sa-Th 10:00-21:00, Fr 15:00-21:00",
    });
    expect(parseSetting(hours, "10am to 9pm")).toHaveProperty("problem");
    expect(parseSetting(hours, "")).toEqual({ value: "" });
  });
});

describe("groupSettings", () => {
  it("groups by key prefix with readable titles, in console order", () => {
    const g = groupSettings([
      { ...num, key: "mystery.knob" },
      num,
      { ...num, key: "order.unpaidExpiryMinutes" },
      { ...num, key: "toString.x" },
    ]);
    expect(g.map((x) => [x.key, x.title])).toEqual([
      ["order", "Orders"],
      ["cartReminder", "Basket reminders"],
      ["other", "Other"],
    ]);
    expect(g[2].items.map((s) => s.key)).toEqual([
      "mystery.knob",
      "toString.x",
    ]);
  });
  it("shows the WhatsApp chat beside the social profiles (D-77)", () => {
    const g = groupSettings([
      { ...num, key: "store.name" },
      { ...num, key: "store.whatsappNumber" },
      { ...num, key: "social.facebook" },
      { ...num, key: "store.whatsappMessage" },
    ]);
    expect(g.map((x) => [x.key, x.items.map((s) => s.key)])).toEqual([
      ["store", ["store.name"]],
      [
        "social",
        ["store.whatsappNumber", "social.facebook", "store.whatsappMessage"],
      ],
    ]);
  });
});

describe("settings drafts (D-109)", () => {
  const text = {
    ...num,
    key: "social.facebook",
    type: "text" as const,
    maxLength: 200,
    format: "url" as const,
    value: "",
    defaultValue: "",
  };
  const flag = {
    ...num,
    key: "feature.x",
    type: "boolean" as const,
    value: false,
    defaultValue: false,
  };

  it("sees a change only where the draft differs from what is saved", () => {
    expect(isChanged(num, undefined)).toBe(false);
    expect(isChanged(num, "3")).toBe(false);
    expect(isChanged(num, "4")).toBe(true);
    expect(isChanged(flag, true)).toBe(true);
  });

  it("saves every change at once, or none while one is wrong", () => {
    expect(
      buildSave([num, text, flag], {
        [num.key]: "5",
        [flag.key]: true,
      }),
    ).toEqual({ values: { [num.key]: 5, [flag.key]: true } });
    expect(
      buildSave([num, text], { [num.key]: "5", [text.key]: "facebook.com" }),
    ).toEqual({
      problems: { [text.key]: "A full address starting with https://" },
    });
  });

  it("sends a value typed back to its default as a reset", () => {
    const saved = { ...num, value: 6, source: "saved" as const };
    expect(buildSave([saved], { [num.key]: "3" })).toEqual({
      values: { [num.key]: null },
    });
  });

  it("reads the default the way staff say it", () => {
    expect(defaultText(num)).toBe("3 hours");
    expect(defaultText(flag)).toBe("Off");
    expect(defaultText(text)).toBe("(empty)");
  });

  it("finds a setting by any word of its label, description or key", () => {
    const s = {
      ...text,
      label: "Facebook page",
      description: "The full address",
    };
    expect(matchesSearch(s, "facebook")).toBe(true);
    expect(matchesSearch(s, "full page")).toBe(true);
    expect(matchesSearch(s, "social.face")).toBe(true);
    expect(matchesSearch(s, "instagram")).toBe(false);
  });
});
