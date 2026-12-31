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
