import { describe, expect, it } from "vitest";
import { EMPTY_OCCASION, monthName, occasionSchema } from "./occasion.schema";

const ok = { ...EMPTY_OCCASION, label: "Amma's birthday", consent: true };
const issues = (v: unknown) =>
  occasionSchema.safeParse(v).error?.issues.map((i) => i.message) ?? [];

describe("occasion form (D-100)", () => {
  it("accepts a named day with consent and tidies the name", () => {
    const r = occasionSchema.parse({ ...ok, label: "  Amma's   birthday " });
    expect(r.label).toBe("Amma's birthday");
  });

  it("needs a name, consent and a day the month has", () => {
    expect(issues({ ...ok, label: "  " })).toContain("label");
    expect(issues({ ...ok, consent: false })).toContain("consent");
    expect(issues({ ...ok, month: 4, day: 31 })).toContain("day");
    expect(issues({ ...ok, month: 2, day: 29 })).toEqual([]);
  });

  it("names months", () => {
    expect(monthName(1)).toBe("January");
    expect(monthName(12)).toBe("December");
  });
});
