import { z } from "zod";
import { isRecoveryCodeShape } from "./auth.schema";

/**
 * Staff two-factor forms. Mirrors the API (`TotpCodeDto`, `TotpDisableDto`):
 * a 6-digit code, and the password to turn it off or to make new recovery
 * codes, where a recovery code may stand in for the app's code. The API is
 * the authority; it also refuses a code that was already used.
 */
const code = z.string().regex(/^\d{6}$/, { message: "code" });

export const twoFactorCodeSchema = z.object({ code });
export type TwoFactorCodeInput = z.infer<typeof twoFactorCodeSchema>;

/** A code from the app, or (phone lost) one of the recovery codes. */
const secondFactor = z
  .string()
  .trim()
  .refine((v) => /^\d{6}$/.test(v) || isRecoveryCodeShape(v), {
    message: "secondFactor",
  });

export const twoFactorDisableSchema = z.object({
  password: z.string().min(1, { message: "required" }).max(100),
  code: secondFactor,
});
export type TwoFactorDisableInput = z.infer<typeof twoFactorDisableSchema>;

/** The recovery codes as a text file to save (shown once; never stored by the browser). */
export const recoveryCodesText = (codes: string[], account: string): string =>
  [
    `NASCH two-factor recovery codes for ${account}`,
    "Each code signs you in once. Keep them away from your phone.",
    "",
    ...codes,
    "",
  ].join("\n");

/** Apps show "123 456"; the field keeps the digits only. */
export const codeDigits = (v: unknown): string =>
  typeof v === "string" ? v.replace(/\s/g, "") : "";

/** A base32 setup key in groups of four, as authenticator apps show it. */
export const formatSetupKey = (secret: string): string =>
  secret
    .replace(/\s/g, "")
    .match(/.{1,4}/g)
    ?.join(" ") ?? "";

/**
 * Only an `otpauth://totp/` address may become a link: it is what the API
 * returns, and a link to anything else from this page would be a trap.
 */
export const isOtpauthUrl = (url: string): boolean =>
  /^otpauth:\/\/totp\/[^\s]+\?secret=[A-Z2-7]+/.test(url);
