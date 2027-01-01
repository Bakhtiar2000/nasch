import { afterEach, describe, expect, it, vi } from "vitest";
import { bulkNotice, count, stillPicked, toggleAll, toggleId } from "./bulk";
import { bulkStatusConfirm, statusConfirm } from "./order-actions";
import { dismissToast, getToasts } from "../toast";

describe("bulkNotice", () => {
  afterEach(() => {
    for (const x of getToasts()) dismissToast(x.id);
    vi.unstubAllGlobals();
  });
  const r = {
    updated: 2,
    failed: 1,
    results: [
      { id: "a", ok: true },
      { id: "b", ok: false, message: "Already hidden" },
      { id: "c", ok: true },
    ],
    message: "2 questions hidden. 1 not changed: Already hidden",
  };

  it("shows the API's message, as a problem when some were left alone", () => {
    vi.stubGlobal("window", globalThis);
    bulkNotice(r);
    expect(getToasts().at(-1)).toMatchObject({
      text: "2 questions hidden. 1 not changed: Already hidden",
      tone: "error",
    });
    bulkNotice({ ...r, failed: 0, message: "3 questions hidden" });
    expect(getToasts().at(-1)?.tone).toBe("success");
  });

  it("keeps ticked only what was left alone", () => {
    expect(stillPicked(r)).toEqual(["b"]);
  });
  it("reads well for one", () => {
    expect(count(1, "review")).toBe("1 review");
    expect(count(0, "review")).toBe("0 reviews");
  });
});

describe("picking rows", () => {
  it("toggles one, and all on the page", () => {
    expect(toggleId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleId(["a", "b"], "a")).toEqual(["b"]);
    expect(toggleAll(["x"], ["a", "b"])).toEqual(["x", "a", "b"]);
    expect(toggleAll(["x", "a", "b"], ["a", "b"])).toEqual(["x"]);
    expect(toggleAll([], [])).toEqual([]);
  });
});

describe("order status questions", () => {
  it("asks before a move the customer hears about, and says so", () => {
    const q = statusConfirm("SHIPPED", "NSC-1042");
    expect(q?.title).toBe("Mark NSC-1042 as shipped?");
    expect(q?.body).toMatch(/on its way/);
    expect(q?.confirmLabel).toBe("Mark as shipped");
  });
  it("does not ask for kitchen steps", () => {
    expect(statusConfirm("PREPARING", "NSC-1")).toBeNull();
    expect(statusConfirm("READY_TO_SHIP", "NSC-1")).toBeNull();
  });
  it("marks ending an order as dangerous", () => {
    expect(statusConfirm("CANCELLED", "NSC-1")?.tone).toBe("danger");
    expect(statusConfirm("REJECTED", "NSC-1")?.confirmLabel).toBe(
      "Reject order",
    );
  });
  it("speaks of each customer in a bulk move", () => {
    expect(bulkStatusConfirm("DELIVERED", 3)?.body).toMatch(
      /^Each customer gets a message/,
    );
    expect(bulkStatusConfirm("DELIVERED", 1)?.title).toBe(
      "Mark 1 order as delivered?",
    );
  });
});
