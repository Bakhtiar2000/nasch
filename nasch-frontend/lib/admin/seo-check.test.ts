import { describe, expect, it } from "vitest";
import { siteConfig } from "@/site.config";
import { clip, pageTitle, seoAdvice } from "./seo-check";

const brand = siteConfig.brand.name;
const warns = (a: ReturnType<typeof seoAdvice>) =>
  a.filter((x) => x.level === "warn").map((x) => x.text);

describe("pageTitle", () => {
  it("follows the storefront's title template", () => {
    expect(pageTitle(" Velvet Dark ")).toBe(`Velvet Dark · ${brand}`);
    expect(pageTitle("")).toBe(brand);
  });
});

describe("clip", () => {
  it("cuts on a word with an ellipsis, and leaves short text alone", () => {
    expect(clip("short  text", 20)).toBe("short text");
    expect(clip("one two three four five", 12)).toBe("one two…");
    expect(clip("x".repeat(30), 10)).toBe(`${"x".repeat(9)}…`);
  });
});

describe("seoAdvice", () => {
  const good = {
    title: "Velvet Dark",
    description:
      "Smooth 70% dark chocolate, made by hand in Dhaka with single-origin cocoa.",
  };

  it("is all clear for a good title and description", () => {
    expect(warns(seoAdvice(good))).toEqual([]);
  });

  it("warns about missing, short and long text", () => {
    expect(warns(seoAdvice({ title: "", description: "" }))).toHaveLength(2);
    expect(warns(seoAdvice({ ...good, description: "Dark." }))[0]).toMatch(
      /short/,
    );
    expect(
      warns(seoAdvice({ ...good, description: "d".repeat(161) }))[0],
    ).toMatch(/161 characters/);
    expect(warns(seoAdvice({ ...good, title: "T".repeat(60) }))[0]).toMatch(
      /search results cut it/,
    );
  });

  it("counts photos without alt text, and asks for a photo when there is none", () => {
    expect(warns(seoAdvice({ ...good, imageAlts: ["Box", " "] }))[0]).toMatch(
      /1 of 2 photos has no alt text/,
    );
    expect(warns(seoAdvice({ ...good, imageAlts: [] }))[0]).toMatch(
      /Add a photo/,
    );
    expect(warns(seoAdvice({ ...good, imageAlts: ["Box"] }))).toEqual([]);
  });

  it("says so when the page is hidden from search engines", () => {
    expect(warns(seoAdvice({ ...good, noindex: true }))[0]).toMatch(
      /Hidden from search engines/,
    );
  });
});
