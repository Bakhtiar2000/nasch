import { describe, expect, it } from "vitest";
import { t } from ".";

const keys = (o: object, p = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`],
  );

describe("messages", () => {
  it("have no empty strings", () => {
    for (const k of keys(t)) {
      const v = k
        .split(".")
        .reduce<unknown>((a, p) => (a as Record<string, unknown>)[p], t);
      expect(String(v).trim().length, k).toBeGreaterThan(0);
    }
  });
});
