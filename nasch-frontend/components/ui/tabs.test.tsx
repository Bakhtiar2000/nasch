// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { Tabs } from "./tabs";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const mounted = vi.fn();
function Draft() {
  const [v, setV] = useState("");
  return (
    <input
      aria-label="Draft"
      value={v}
      onChange={(e) => setV(e.target.value)}
    />
  );
}
function Counted() {
  useEffect(() => mounted(), []);
  return <p>Speed</p>;
}

const show = () =>
  render(
    <Tabs
      label="Sections"
      tabs={[
        { id: "store", label: "Store", content: <Draft /> },
        { id: "social", label: "Social", content: <p>Profiles</p> },
        { id: "speed", label: "Speed", content: <Counted /> },
      ]}
    />,
  );

const tab = (name: string) => screen.getByRole("tab", { name });
const selected = () =>
  screen
    .getAllByRole("tab")
    .filter((t) => t.getAttribute("aria-selected") === "true")
    .map((t) => t.textContent);

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/admin/settings");
  mounted.mockClear();
});

describe("Tabs", () => {
  it("opens the first tab, or the one the address names", () => {
    window.history.replaceState(null, "", "/admin/settings?tab=social");
    show();
    expect(selected()).toEqual(["Social"]);
    expect(screen.getByText("Profiles")).toBeTruthy();
  });

  it("links each tab to its panel and keeps one tab stop", () => {
    show();
    const store = tab("Store");
    const panel = document.getElementById(
      store.getAttribute("aria-controls")!,
    )!;
    expect(panel.getAttribute("role")).toBe("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(store.id);
    expect(store.tabIndex).toBe(0);
    expect(tab("Social").tabIndex).toBe(-1);
  });

  it("puts the open tab in the address, none for the first", () => {
    show();
    fireEvent.click(tab("Social"));
    expect(window.location.search).toBe("?tab=social");
    fireEvent.click(tab("Store"));
    expect(window.location.search).toBe("");
  });

  it("moves and focuses with the arrow keys, Home and End", () => {
    show();
    fireEvent.keyDown(tab("Store"), { key: "ArrowRight" });
    expect(selected()).toEqual(["Social"]);
    expect(document.activeElement).toBe(tab("Social"));
    fireEvent.keyDown(tab("Social"), { key: "End" });
    expect(selected()).toEqual(["Speed"]);
    fireEvent.keyDown(tab("Speed"), { key: "ArrowRight" });
    expect(selected()).toEqual(["Store"]);
  });

  it("loads a panel only when opened, and keeps what was typed", () => {
    show();
    expect(mounted).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Draft"), {
      target: { value: "half-typed" },
    });
    fireEvent.click(tab("Speed"));
    expect(mounted).toHaveBeenCalledTimes(1);
    fireEvent.click(tab("Store"));
    expect((screen.getByLabelText("Draft") as HTMLInputElement).value).toBe(
      "half-typed",
    );
    expect(mounted).toHaveBeenCalledTimes(1);
  });
});
