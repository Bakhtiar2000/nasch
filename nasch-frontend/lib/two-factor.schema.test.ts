import { describe, expect, it } from "vitest";
import {
  codeDigits,
  formatSetupKey,
  isOtpauthUrl,
  recoveryCodesText,
  twoFactorCodeSchema,
  twoFactorDisableSchema,
} from "./two-factor.schema";

describe("two-factor forms", () => {
  it("takes six digits, spaces allowed as apps show them", () => {
    expect(twoFactorCodeSchema.parse({ code: codeDigits("123 456") })).toEqual({
      code: "123456",
    });
    for (const bad of ["", "12345", "1234567", "abcdef"])
      expect(twoFactorCodeSchema.safeParse({ code: bad }).success).toBe(false);
  });

  it("needs the password to turn it off", () => {
    expect(
      twoFactorDisableSchema.safeParse({ password: "", code: "123456" })
        .success,
    ).toBe(false);
    expect(
      twoFactorDisableSchema.safeParse({ password: "pw", code: "123456" })
        .success,
    ).toBe(true);
  });

  it("groups the setup key in fours", () => {
    expect(formatSetupKey("JBSWY3DPEHPK3PXPJBSW")).toBe(
      "JBSW Y3DP EHPK 3PXP JBSW",
    );
  });

  it("links only to an authenticator address", () => {
    expect(
      isOtpauthUrl(
        "otpauth://totp/NASCH:a%40b.c?secret=JBSWY3DPEHPK3PXP&issuer=NASCH",
      ),
    ).toBe(true);
    expect(isOtpauthUrl("javascript:alert(1)")).toBe(false);
    expect(isOtpauthUrl("https://evil.example/?secret=ABC")).toBe(false);
  });
});

describe("two-factor recovery codes (D-98)", () => {
  it("lets a recovery code stand in for the app's code when turning it off", () => {
    for (const code of [
      "ABCD-EFGH-JKMN-PQRS",
      "abcd efgh jkmn pqrs",
      "ABCDEFGHJKMNPQRS",
    ])
      expect(
        twoFactorDisableSchema.safeParse({ password: "pw", code }).success,
      ).toBe(true);
    for (const code of ["ABCD-EFGH", "ABCD-EFGH-JKMN-PQR0", "12345"])
      expect(
        twoFactorDisableSchema.safeParse({ password: "pw", code }).success,
      ).toBe(false);
  });

  it("writes the codes one per line under a heading naming the account", () => {
    const text = recoveryCodesText(
      ["AAAA-BBBB-CCCC-DDDD", "EEEE-FFFF-GGGG-HHHH"],
      "nadia@example.com",
    );
    expect(text.split("\n")[0]).toContain("nadia@example.com");
    expect(text).toContain("\nAAAA-BBBB-CCCC-DDDD\nEEEE-FFFF-GGGG-HHHH\n");
  });
});
