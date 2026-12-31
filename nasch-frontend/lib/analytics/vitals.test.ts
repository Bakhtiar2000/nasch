import { describe, expect, it } from "vitest";
import { routeKey, sampleOf } from "./vitals";

describe("routeKey", () => {
  it("names the kind of page, never the address", () => {
    expect(routeKey("https://n.example/")).toBe("/");
    expect(routeKey("https://n.example/shop?sort=price_asc")).toBe("/shop");
    expect(routeKey("/product/velvet-dark")).toBe("/product/[slug]");
    expect(routeKey("/order/NA-1001?phone=01700000000")).toBe(
      "/order/[number]",
    );
    expect(routeKey("/search?q=gift")).toBe("/search");
    expect(routeKey("/account/orders")).toBe("/account");
    expect(routeKey("/blog/eid-boxes/")).toBe("/blog/[slug]");
    expect(routeKey("/about-us")).toBe("/[page]");
    expect(routeKey("/a/b/c")).toBe("other");
  });
});

describe("sampleOf", () => {
  it("rounds values, prefers the navigation's own address, and drops other measures", () => {
    expect(
      sampleOf(
        {
          name: "LCP",
          value: 2345.67,
          navigationURL: "https://n.example/product/x",
        },
        "https://n.example/",
        true,
      ),
    ).toEqual({
      name: "LCP",
      value: 2346,
      route: "/product/[slug]",
      device: "MOBILE",
    });
    expect(sampleOf({ name: "CLS", value: 0.123456 }, "/", false)).toEqual({
      name: "CLS",
      value: 0.1235,
      route: "/",
      device: "DESKTOP",
    });
    expect(sampleOf({ name: "FID", value: 3 }, "/", false)).toBeNull();
  });
});
