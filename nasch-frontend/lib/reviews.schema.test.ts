import { describe, expect, it } from "vitest";
import {
  moderationSchema,
  reviewCount,
  reviewPayload,
  reviewSchema,
  starShares,
} from "./reviews.schema";

describe("reviewSchema", () => {
  it("accepts a rating of 1 to 5 and at least 10 characters", () => {
    expect(
      reviewSchema.safeParse({ rating: 4, title: "", body: "Rich and smooth." })
        .success,
    ).toBe(true);
  });
  it("names the problem with a message key", () => {
    const r = reviewSchema.safeParse({ rating: 0, title: "", body: "short" });
    expect(r.success).toBe(false);
    const msgs = r.error!.issues.map((i) => i.message).sort();
    expect(msgs).toEqual(["bodyShort", "rating"]);
  });
  it("counts the body after trimming", () => {
    expect(
      reviewSchema.safeParse({ rating: 5, title: "", body: "   tiny     " })
        .success,
    ).toBe(false);
  });
});

describe("reviewPayload", () => {
  it("leaves out an empty title", () => {
    expect(
      reviewPayload({ rating: 5, title: "  ", body: " Lovely cake " }),
    ).toEqual({
      rating: 5,
      body: "Lovely cake",
    });
  });
});

describe("moderationSchema", () => {
  it("needs a reason to reject, not to approve", () => {
    expect(
      moderationSchema.safeParse({ status: "APPROVED", note: "" }).success,
    ).toBe(true);
    expect(
      moderationSchema.safeParse({ status: "REJECTED", note: "" }).success,
    ).toBe(false);
    expect(
      moderationSchema.safeParse({
        status: "REJECTED",
        note: "Contains a phone number",
      }).success,
    ).toBe(true);
  });
});

describe("reviewCount and starShares", () => {
  it("reads one review as singular", () => {
    const t = { count: "{n} reviews", one: "1 review" };
    expect(reviewCount(1, t)).toBe("1 review");
    expect(reviewCount(12, t)).toBe("12 reviews");
  });
  it("gives each star its share, five first", () => {
    expect(starShares({ 1: 0, 2: 1, 3: 0, 4: 3, 5: 0 })).toEqual([
      { stars: 5, count: 0, percent: 0 },
      { stars: 4, count: 3, percent: 75 },
      { stars: 3, count: 0, percent: 0 },
      { stars: 2, count: 1, percent: 25 },
      { stars: 1, count: 0, percent: 0 },
    ]);
    expect(starShares({})[0].percent).toBe(0);
  });
});
