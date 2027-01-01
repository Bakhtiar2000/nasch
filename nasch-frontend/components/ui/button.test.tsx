// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Button } from "./button";

afterEach(cleanup);

describe("Button loading (D-110)", () => {
  it("keeps its label, shows it is busy and cannot be pressed again", () => {
    render(<Button loading>Save product</Button>);
    const b = screen.getByRole("button", { name: "Save product" });
    expect(b.getAttribute("aria-busy")).toBe("true");
    expect((b as HTMLButtonElement).disabled).toBe(true);
    expect(b.querySelector("svg.animate-spin")).not.toBeNull();
  });

  it("is an ordinary button otherwise", () => {
    render(<Button>Save product</Button>);
    const b = screen.getByRole("button", { name: "Save product" });
    expect(b.hasAttribute("aria-busy")).toBe(false);
    expect((b as HTMLButtonElement).disabled).toBe(false);
    expect(b.querySelector("svg")).toBeNull();
  });
});
