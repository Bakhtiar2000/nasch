import { describe, expect, it } from "vitest";
import { isLocale, localePath } from "./i18n";
import { bn } from "./messages/bn";
import { en } from "./messages/en";

describe("localePath", () => {
  it("leaves Bengali unprefixed", () =>
    expect(localePath("bn", "/login")).toBe("/login"));
  it("prefixes English", () => {
    expect(localePath("en", "/login")).toBe("/en/login");
    expect(localePath("en", "/")).toBe("/en");
  });
  it("knows its locales", () => {
    expect(isLocale("bn")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });
});

const keys = (o: object, p = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`],
  );

describe("messages", () => {
  it("have the same keys in both languages and no empty strings", () => {
    expect(keys(bn).sort()).toEqual(keys(en).sort());
    for (const dict of [bn, en])
      for (const k of keys(dict)) {
        const v = k
          .split(".")
          .reduce<unknown>((a, p) => (a as Record<string, unknown>)[p], dict);
        expect(String(v).trim().length, k).toBeGreaterThan(0);
      }
  });
});
