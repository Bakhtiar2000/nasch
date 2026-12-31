import { describe, expect, it } from "vitest";
import {
  acceptInviteSchema,
  loginSchema,
  normalisePhone,
  registerSchema,
} from "./auth.schema";

describe("normalisePhone", () => {
  it.each([
    ["01712345678", "01712345678"],
    ["+8801712345678", "01712345678"],
    ["8801712345678", "01712345678"],
    ["017 1234-5678", "01712345678"],
    ["০১৭১২৩৪৫৬৭৮", "01712345678"],
  ])("accepts %s", (input, out) => expect(normalisePhone(input)).toBe(out));

  it.each(["01212345678", "0171234567", "12345", "+4412345678901", ""])(
    "rejects %s",
    (input) => expect(normalisePhone(input)).toBeNull(),
  );
});

describe("registerSchema", () => {
  const ok = {
    fullName: "Ayesha",
    phone: "01712345678",
    email: "",
    password: "Sweet-Treats-9",
  };
  it("accepts a blank optional email", () =>
    expect(registerSchema.safeParse(ok).success).toBe(true));
  it("rejects a bad email and a short password with message keys", () => {
    const r = registerSchema.safeParse({
      ...ok,
      email: "nope",
      password: "short",
    });
    expect(r.success).toBe(false);
    const msgs = r.error!.issues.map((i) => i.message);
    expect(msgs).toEqual(expect.arrayContaining(["email", "passwordMin"]));
  });
  it("takes the texted code when sign-up asks for it, blank before", () => {
    expect(registerSchema.safeParse({ ...ok, phoneCode: "" }).success).toBe(
      true,
    );
    expect(
      registerSchema.safeParse({ ...ok, phoneCode: "123456" }).success,
    ).toBe(true);
    expect(registerSchema.safeParse({ ...ok, phoneCode: "12" }).success).toBe(
      false,
    );
  });
});

describe("loginSchema", () => {
  it("allows an empty authenticator code field (hidden until needed)", () =>
    expect(
      loginSchema.safeParse({
        identifier: "a@b.co",
        password: "x",
        totpCode: "",
      }).success,
    ).toBe(true));
  it("rejects a malformed code", () =>
    expect(
      loginSchema.safeParse({
        identifier: "a@b.co",
        password: "x",
        totpCode: "12",
      }).success,
    ).toBe(false));
  it("takes a recovery code typed loosely, and refuses what cannot be one", () => {
    const base = { identifier: "a@b.co", password: "x" };
    expect(
      loginSchema.safeParse({ ...base, recoveryCode: "abcd-efgh-jkmn-pqrs" })
        .success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ ...base, recoveryCode: "123456" }).success,
    ).toBe(false);
  });
});

describe("acceptInviteSchema", () => {
  it("requires matching passwords", () => {
    const r = acceptInviteSchema.safeParse({
      password: "Strong-Pass-1",
      confirm: "other",
    });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].path).toEqual(["confirm"]);
  });
});
