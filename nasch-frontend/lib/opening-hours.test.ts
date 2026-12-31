import { describe, expect, it } from "vitest";
import {
  daysLabel,
  openingHoursProblem,
  openingHoursSpecification,
  parseOpeningHours,
} from "./opening-hours";

describe("opening hours (D-87)", () => {
  it("reads day groups, including a range that wraps the week", () => {
    const g = parseOpeningHours("Sa-Th 10:00-21:00, Fr 15:00-21:00");
    expect(g).toHaveLength(2);
    expect(g![0].days).toEqual(["Sa", "Su", "Mo", "Tu", "We", "Th"]);
    expect(daysLabel(g![0])).toBe("Saturday – Thursday");
    expect(daysLabel(g![1])).toBe("Friday");
  });

  it("treats empty or unreadable text as no hours", () => {
    expect(parseOpeningHours("")).toBeNull();
    expect(parseOpeningHours(null)).toBeNull();
    expect(parseOpeningHours("10am to 9pm")).toBeNull();
    expect(parseOpeningHours("Fr 21:00-15:00")).toBeNull();
    expect(openingHoursProblem("Mo 09:00-17:00")).toBeNull();
    expect(openingHoursProblem("Monday")).toMatch(/Sa-Th/);
  });

  it("writes schema.org specifications, midnight as 23:59", () => {
    const spec = openingHoursSpecification(
      parseOpeningHours("Fr 15:00-24:00")!,
    );
    expect(spec).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["https://schema.org/Friday"],
        opens: "15:00",
        closes: "23:59",
      },
    ]);
  });
});
