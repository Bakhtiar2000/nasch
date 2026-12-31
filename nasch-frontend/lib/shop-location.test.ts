import { describe, expect, it } from "vitest";
import { shopLocation } from "./shop-location";

describe("shopLocation (D-87)", () => {
  it("is nothing until a street address and a city are set", () => {
    expect(shopLocation({})).toBeNull();
    expect(
      shopLocation({ "store.streetAddress": "House 1, Road 2" }),
    ).toBeNull();
    expect(
      shopLocation({ "store.streetAddress": " ", "store.city": "Dhaka" }),
    ).toBeNull();
  });

  it("keeps only readable hours and an https map link", () => {
    const shop = shopLocation({
      "store.streetAddress": "House 1, Road 2, Gulshan 2",
      "store.city": "Dhaka",
      "store.postalCode": "1212",
      "store.openingHours": "Sa-Th 10:00-21:00",
      "store.mapUrl": "http://maps.example/x",
    });
    expect(shop).toMatchObject({
      streetAddress: "House 1, Road 2, Gulshan 2",
      city: "Dhaka",
      postalCode: "1212",
      mapUrl: null,
    });
    expect(shop!.hours).toHaveLength(1);
    expect(
      shopLocation({
        "store.streetAddress": "a",
        "store.city": "b",
        "store.openingHours": "all day",
      })!.hours,
    ).toBeNull();
  });
});
