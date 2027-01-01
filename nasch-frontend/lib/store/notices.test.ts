import { describe, expect, it } from "vitest";
import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { t } from "../messages";
import { apiMessage, errorText, messageOf, noticeFor } from "./notices";

const ok = { data: { success: true, message: "Coupon created", data: {} } };
const failed = (
  status: number,
  message: unknown,
): { error: FetchBaseQueryError } => ({
  error: { status, data: { success: false, message } },
});

describe("noticeFor (D-110)", () => {
  it("tells how a change went, in the API's own words", () => {
    expect(noticeFor("mutation", "POST", ok)).toEqual({
      text: "Coupon created",
      tone: "success",
    });
    expect(
      noticeFor("mutation", "delete", failed(409, "Coupon is in use")),
    ).toEqual({ text: "Coupon is in use", tone: "error" });
  });

  it("never speaks for a read, even one run as a mutation (CSV exports)", () => {
    expect(noticeFor("query", "POST", ok)).toBeNull();
    expect(noticeFor("mutation", "GET", failed(500, "x"))).toBeNull();
  });

  it("leaves to the screen what its endpoint says the screen handles", () => {
    const err = failed(428, "Enter the code");
    expect(noticeFor("mutation", "POST", err, "success")).toBeNull();
    expect(noticeFor("mutation", "POST", ok, "success")?.tone).toBe("success");
    expect(noticeFor("mutation", "POST", ok, "errors")).toBeNull();
    expect(noticeFor("mutation", "POST", err, "errors")?.tone).toBe("error");
    expect(noticeFor("mutation", "POST", ok, "none")).toBeNull();
    expect(noticeFor("mutation", "POST", err, "none")).toBeNull();
  });

  it("stays quiet on a success with nothing to say", () => {
    expect(noticeFor("mutation", "PUT", { data: null })).toBeNull();
    expect(
      noticeFor("mutation", "PUT", { data: { message: "  " } }),
    ).toBeNull();
  });
});

describe("the words of a failure", () => {
  it("uses the API's reason, the first of a list, or a plain fallback", () => {
    expect(errorText(failed(400, ["Code is too short", "x"]).error)).toBe(
      "Code is too short",
    );
    expect(errorText(failed(500, undefined).error)).toBe(t.errors.generic);
    expect(apiMessage(undefined, "Could not load")).toBe("Could not load");
  });

  it("says the connection failed when no answer came back", () => {
    expect(
      errorText({ status: "FETCH_ERROR", error: "TypeError: Failed to fetch" }),
    ).toBe(t.errors.network);
  });

  it("reads a message only from an envelope that has one", () => {
    expect(messageOf({ message: " Saved " })).toBe("Saved");
    expect(messageOf("Saved")).toBeNull();
    expect(messageOf({ message: 3 })).toBeNull();
  });
});
