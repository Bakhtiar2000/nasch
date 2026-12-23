import { describe, expect, it } from "vitest";
import { RECENT_MAX, parseRecent, remember } from "./recent";

describe("recently viewed", () => {
  it("puts the latest first without repeats", () => {
    expect(remember(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  });
  it("keeps at most the limit", () => {
    const many = Array.from({ length: 20 }, (_, i) => `p-${i}`);
    expect(remember(many, "new")).toHaveLength(RECENT_MAX);
  });
  it("ignores what is not a slug", () => {
    expect(remember(["a"], "<script>")).toEqual(["a"]);
    expect(parseRecent('["a","B C",3,"b"]')).toEqual(["a", "b"]);
    expect(parseRecent("not json")).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    expect(parseRecent(null)).toEqual([]);
  });
});
