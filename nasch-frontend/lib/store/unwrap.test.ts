import { describe, expect, it } from "vitest";
import { unwrap } from "./base-api";

describe("unwrap", () => {
  it("returns the payload of an envelope, falsy ones included", () => {
    expect(unwrap({ success: true, statusCode: 200, data: { id: 1 } })).toEqual(
      { id: 1 },
    );
    expect(unwrap({ success: true, statusCode: 200, data: null })).toBeNull();
    expect(unwrap({ success: true, statusCode: 200, data: 0 })).toBe(0);
    expect(unwrap({ success: true, statusCode: 200, data: false })).toBe(false);
  });

  it("treats an envelope without data as nothing, never as the record", () => {
    expect(
      unwrap({ success: true, statusCode: 200, message: "ok" }),
    ).toBeNull();
  });

  it("passes anything else through", () => {
    expect(unwrap([1, 2])).toEqual([1, 2]);
    expect(unwrap({ id: 1 })).toEqual({ id: 1 });
    expect(unwrap(null)).toBeNull();
  });
});
