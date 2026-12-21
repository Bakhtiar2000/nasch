import { z } from "zod";

/** Mirrors the backend rules (BD mobile, password policy). The backend is the authority. */
export const BD_PHONE_LOCAL = /^01[3-9]\d{8}$/;
export const PASSWORD_MIN = 8;

const toLatinDigits = (v: string) =>
  v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

/** Accepts 01XXXXXXXXX, +8801XXXXXXXXX, 8801XXXXXXXXX and Bengali digits. */
export function normalisePhone(input: string): string | null {
  const digits = toLatinDigits(input).replace(/[\s-]/g, "");
  const local = digits.replace(/^(\+?880)/, "0");
  return BD_PHONE_LOCAL.test(local) ? local : null;
}

const phone = z
  .string()
  .trim()
  .refine((v) => normalisePhone(v) !== null, { message: "phone" });
const password = z
  .string()
  .min(PASSWORD_MIN, { message: "passwordMin" })
  .max(100);
const code = z
  .string()
  .trim()
  .regex(/^\d{6}$/, { message: "code" });

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, { message: "required" }).max(120),
  password: z.string().min(1, { message: "required" }).max(100),
  totpCode: z
    .string()
    .trim()
    .regex(/^(\d{6})?$/, { message: "code" })
    .optional(),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, { message: "required" }).max(80),
  phone,
  email: z.union([
    z.literal(""),
    z.string().trim().email({ message: "email" }),
  ]),
  password,
});

export const forgotSchema = z.object({
  identifier: z.string().trim().min(3, { message: "required" }).max(120),
});

export const resetSchema = z.object({
  identifier: z.string().trim().min(3).max(120),
  code,
  newPassword: password,
});

export const acceptInviteSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "mismatch",
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotInput = z.infer<typeof forgotSchema>;
export type ResetInput = z.infer<typeof resetSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
