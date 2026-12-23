import { describe, expect, it } from "vitest";
import { authorised, tagsOf } from "./revalidate";

const SECRET = "s".repeat(40);

describe("authorised", () => {
  it("takes only the exact bearer secret", () => {
    expect(authorised(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(authorised(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(authorised(SECRET, SECRET)).toBe(false);
    expect(authorised(null, SECRET)).toBe(false);
  });

  it("is closed while the secret is unset or short", () => {
    expect(authorised("Bearer ", undefined)).toBe(false);
    expect(authorised("Bearer short", "short")).toBe(false);
  });
});

describe("tagsOf", () => {
  it("returns the known tags once each", () => {
    expect(tagsOf({ tags: ["reviews", "catalogue", "reviews"] })).toEqual([
      "reviews",
      "catalogue",
    ]);
  });

  it("refuses anything else", () => {
    expect(tagsOf({ tags: ["catalogue", "everything"] })).toBeNull();
    expect(tagsOf({ tags: [] })).toBeNull();
    expect(tagsOf({ tags: "catalogue" })).toBeNull();
    expect(tagsOf(null)).toBeNull();
  });
});
