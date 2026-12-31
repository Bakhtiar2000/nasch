import { describe, expect, it } from "vitest";
import { botCheckHeaders, withoutBotCheck } from "./bot-check";

describe("bot check (D-93)", () => {
  it("sends the header only with a token", () => {
    expect(botCheckHeaders("tok")).toEqual({ "x-bot-check": "tok" });
    expect(botCheckHeaders(null)).toBeUndefined();
    expect(botCheckHeaders("")).toBeUndefined();
  });

  it("keeps the token out of the body", () => {
    expect(withoutBotCheck({ email: "a@b.co", botCheck: "tok" })).toEqual({
      body: { email: "a@b.co" },
      headers: { "x-bot-check": "tok" },
    });
    expect(withoutBotCheck({ email: "a@b.co" })).toEqual({
      body: { email: "a@b.co" },
      headers: undefined,
    });
  });
});
