import { describe, expect, it } from "vitest";
import { answerSchema, askSchema, faqSchema } from "./questions.schema";

describe("question schemas (D-90)", () => {
  it("trims and bounds a customer question", () => {
    expect(askSchema.parse({ question: "  Is it nut free?  " })).toEqual({
      question: "Is it nut free?",
    });
    expect(
      askSchema.safeParse({ question: "Nuts?" }).error?.issues[0].message,
    ).toBe("short");
    expect(
      askSchema.safeParse({ question: "x".repeat(501) }).error?.issues[0]
        .message,
    ).toBe("long");
  });

  it("needs an answer for staff entries", () => {
    expect(answerSchema.safeParse(" ").success).toBe(false);
    expect(
      faqSchema.safeParse({
        question: "How do I store it?",
        answer: "Cool, dry.",
      }).success,
    ).toBe(true);
  });
});
