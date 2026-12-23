import { describe, expect, it } from "vitest";
import {
  campaignSchema,
  fromDhakaInput,
  toCampaignBody,
  toDhakaInput,
} from "./campaigns";

describe("Dhaka time inputs", () => {
  it("shows an instant as Dhaka wall-clock time", () => {
    expect(toDhakaInput("2026-12-24T04:00:00.000Z")).toBe("2026-12-24T10:00");
    expect(toDhakaInput("2026-12-31T20:30:00.000Z")).toBe("2027-01-01T02:30");
    expect(toDhakaInput(null)).toBe("");
  });

  it("reads the input as Dhaka time, whatever the browser zone", () => {
    expect(fromDhakaInput("2026-12-24T10:00")).toBe("2026-12-24T04:00:00.000Z");
    expect(fromDhakaInput("2026-12-24")).toBeNull();
  });

  it("round-trips", () => {
    const iso = "2027-03-01T18:15:00.000Z";
    expect(fromDhakaInput(toDhakaInput(iso))).toBe(iso);
  });
});

describe("campaignSchema", () => {
  const ok = {
    name: " Eid sale ",
    collectionId: "c1",
    discountType: "PERCENT" as const,
    discountValue: "20",
    startsAt: "2026-12-24T10:00",
    endsAt: "2026-12-31T23:59",
    isActive: false,
  };

  it("accepts and builds the body", () => {
    const v = campaignSchema.parse(ok);
    expect(toCampaignBody(v)).toEqual({
      name: "Eid sale",
      collectionId: "c1",
      discountType: "PERCENT",
      discountValue: 20,
      startsAt: "2026-12-24T04:00:00.000Z",
      endsAt: "2026-12-31T17:59:00.000Z",
      isActive: false,
    });
  });

  it("refuses what the server would", () => {
    const fail = (o: object) =>
      campaignSchema.safeParse({ ...ok, ...o }).success;
    expect(fail({ discountValue: "95" })).toBe(false);
    expect(fail({ discountValue: "12.5" })).toBe(false);
    expect(fail({ discountType: "FIXED", discountValue: "0" })).toBe(false);
    expect(fail({ discountType: "FIXED", discountValue: "99.5" })).toBe(true);
    expect(fail({ endsAt: "2026-12-24T10:00" })).toBe(false);
    expect(fail({ endsAt: "2027-04-01T10:00" })).toBe(false);
    expect(fail({ collectionId: "" })).toBe(false);
  });
});
