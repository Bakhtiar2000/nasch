import { describe, expect, it } from "vitest";
import type { AdminSetting } from "../store/settings-api";
import { groupSettings, parseSetting } from "./settings-form";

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
});

describe("groupSettings", () => {
  it("groups by key prefix with readable titles", () => {
    const g = groupSettings([
      num,
      { ...num, key: "order.unpaidExpiryMinutes" },
      { ...num, key: "mystery.knob" },
    ]);
    expect(g.map((x) => x.title)).toEqual([
      "Basket reminders",
      "Orders",
      "Other",
    ]);
  });
});
