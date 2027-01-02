import { describe, expect, it } from "vitest";
import {
  HUSH_MS,
  VISIT_IDLE_MS,
  freshMemory,
  noteBasket,
  noteOutcome,
  noteSaid,
  noteVisit,
  readMemory,
} from "./memory";

const T0 = Date.UTC(2027, 0, 2, 6);

describe("Coco's memory (D-117)", () => {
  it("starts with a first visit", () => {
    expect(noteVisit(null, T0)).toEqual(freshMemory(T0));
  });

  it("stays in the same visit while the visitor is about", () => {
    const m = noteVisit(freshMemory(T0), T0 + VISIT_IDLE_MS);
    expect(m.visits).toBe(1);
    expect(m.lastSeen).toBe(T0 + VISIT_IDLE_MS);
  });

  it("counts a new visit after 30 idle minutes, keeping the last one's end", () => {
    const before = noteBasket(freshMemory(T0), true);
    const m = noteVisit(before, T0 + VISIT_IDLE_MS + 1);
    expect(m).toMatchObject({
      visits: 2,
      visitAt: T0 + VISIT_IDLE_MS + 1,
      prevSeen: T0,
      leftBasket: true,
    });
    // A second call on the same page view is harmless.
    expect(noteVisit(m, m.lastSeen).visits).toBe(2);
  });

  it("records what he said, keeping only recent cool-downs", () => {
    const old = {
      ...freshMemory(T0),
      said: { ancient: T0 - 500 * 86_400_000 },
    };
    const m = noteSaid(old, T0, {
      key: "welcome",
      stage: "buddy",
      line: "Hi",
      next: 2,
    });
    expect(m).toMatchObject({
      saidVisit: 1,
      saidAt: T0,
      said: { welcome: T0 },
      lastLine: "Hi",
      turn: { buddy: 2 },
    });
    expect(m.said.ancient).toBeUndefined();
  });

  it("counts ignored buttons, and resets on use or hush", () => {
    let m = freshMemory(T0);
    m = noteOutcome(m, T0, "timeout", true);
    m = noteOutcome(m, T0, "closed", true);
    expect(m.ignored).toBe(2);
    expect(noteOutcome(m, T0, "timeout", false).ignored).toBe(2);
    expect(noteOutcome(m, T0, "clicked", true).ignored).toBe(0);
    const hushed = noteOutcome(m, T0, "hushed", false);
    expect(hushed).toMatchObject({ ignored: 0, hushUntil: T0 + HUSH_MS });
  });

  it("reads back what it wrote and refuses anything else", () => {
    const m = noteSaid(freshMemory(T0), T0, {
      key: "k",
      stage: "s",
      line: "l",
      next: 1,
    });
    expect(readMemory(JSON.stringify(m))).toEqual(m);
    expect(readMemory(null)).toBeNull();
    expect(readMemory("{bad")).toBeNull();
    expect(readMemory(JSON.stringify({ ...m, visits: 0 }))).toBeNull();
    expect(readMemory(JSON.stringify({ ...m, said: { k: "x" } }))).toBeNull();
  });
});
