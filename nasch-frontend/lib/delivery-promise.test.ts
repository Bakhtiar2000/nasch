import { describe, expect, it } from "vitest";
import { dayWord, promiseLines, timeLeft } from "./delivery-promise";

// 10 March 2031, 10:00 in Dhaka.
const now = Date.parse("2031-03-10T04:00:00Z");

describe("delivery promise words (D-101)", () => {
  it("names days relative to the Dhaka today", () => {
    expect(dayWord("2031-03-10", now)).toBe("today");
    expect(dayWord("2031-03-11", now)).toBe("tomorrow");
    expect(dayWord("2031-03-14", now)).toBe("Friday 14 March");
    // 23:30 in Dhaka is still the 10th there, though it is the 10th UTC too.
    expect(dayWord("2031-03-11", Date.parse("2031-03-10T17:30:00Z"))).toBe(
      "tomorrow",
    );
  });

  it("counts time down in hours and minutes", () => {
    expect(timeLeft(3 * 3_600_000 + 20 * 60_000)).toBe("3 h 20 min");
    expect(timeLeft(45 * 60_000)).toBe("45 min");
    expect(timeLeft(2 * 3_600_000)).toBe("2 h");
    expect(timeLeft(10_000)).toBe("1 min");
  });

  it("words a made-to-order promise", () => {
    expect(
      promiseLines(
        {
          kind: "MADE_TO_ORDER",
          earliest: "2031-03-12",
          orderBy: "2031-03-10T10:00:00Z",
        },
        now,
      ),
    ).toEqual({
      main: "Earliest delivery: Wednesday 12 March",
      countdown: "Order within 6 h for this date",
      detail: "Made fresh for your order.",
    });
    expect(
      promiseLines(
        { kind: "MADE_TO_ORDER", earliest: null, orderBy: null },
        now,
      )?.main,
    ).toMatch(/No delivery days/);
  });

  it("words an in-stock promise, with arrival only when known", () => {
    const base = {
      kind: "IN_STOCK" as const,
      dispatch: "2031-03-10",
      orderBy: null,
    };
    expect(
      promiseLines({ ...base, insideDhaka: null, outsideDhaka: null }, now),
    ).toEqual({
      main: "Leaves our kitchen today",
      countdown: null,
      detail: null,
    });
    expect(
      promiseLines(
        { ...base, insideDhaka: "2031-03-11", outsideDhaka: "2031-03-13" },
        now,
      )?.detail,
    ).toBe("Arrives by tomorrow inside Dhaka · by Thursday 13 March elsewhere");
    expect(
      promiseLines(
        { ...base, insideDhaka: null, outsideDhaka: "2031-03-13" },
        now,
      )?.detail,
    ).toBe("Arrives by Thursday 13 March outside Dhaka");
    expect(
      promiseLines(
        {
          ...base,
          insideDhaka: null,
          outsideDhaka: null,
          orderBy: "2031-03-10T10:00:00Z",
        },
        now,
      )?.countdown,
    ).toBe("Order within 6 h");
    // A cut-off already passed shows no countdown.
    expect(
      promiseLines(
        {
          ...base,
          insideDhaka: null,
          outsideDhaka: null,
          orderBy: "2031-03-10T03:00:00Z",
        },
        now,
      )?.countdown,
    ).toBeNull();
  });

  it("says nothing for an unavailable item", () => {
    expect(promiseLines({ kind: "UNAVAILABLE" }, now)).toBeNull();
  });
});
