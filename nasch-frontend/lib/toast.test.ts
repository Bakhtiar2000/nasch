import { afterEach, describe, expect, it, vi } from "vitest";
import { answerConfirm, confirmAction, getConfirm } from "./confirm";
import { TOAST_MS, dismissToast, getToasts, toast } from "./toast";

afterEach(() => {
  for (const t of getToasts()) dismissToast(t.id);
  vi.useRealTimers();
});

describe("toast", () => {
  it("keeps the newest three and fades each on its own", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    for (const n of [1, 2, 3, 4]) toast(`Saved ${n}`);
    expect(getToasts().map((t) => t.text)).toEqual([
      "Saved 2",
      "Saved 3",
      "Saved 4",
    ]);
    vi.advanceTimersByTime(TOAST_MS.success);
    expect(getToasts()).toEqual([]);
    vi.unstubAllGlobals();
  });
});

describe("confirmAction", () => {
  it("resolves with the answer and clears the question", async () => {
    const asked = confirmAction({ title: "Delete?", confirmLabel: "Delete" });
    expect(getConfirm()?.title).toBe("Delete?");
    answerConfirm(true);
    await expect(asked).resolves.toBe(true);
    expect(getConfirm()).toBeNull();
  });
  it("counts a question replaced by another as no", async () => {
    const first = confirmAction({ title: "A?", confirmLabel: "A" });
    const second = confirmAction({ title: "B?", confirmLabel: "B" });
    await expect(first).resolves.toBe(false);
    answerConfirm(false);
    await expect(second).resolves.toBe(false);
  });
});

describe("toast (D-110)", () => {
  it("shows one copy of a notice said again, with its time started over", () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    toast("Basket updated");
    vi.advanceTimersByTime(TOAST_MS.success - 1000);
    toast("Basket updated");
    expect(getToasts().map((x) => x.text)).toEqual(["Basket updated"]);
    vi.advanceTimersByTime(2000);
    expect(getToasts()).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it("keeps nothing when there is no browser (a server render)", () => {
    expect(typeof window).toBe("undefined");
    expect(toast("Saved")).toBe(0);
    expect(getToasts()).toEqual([]);
  });
});
