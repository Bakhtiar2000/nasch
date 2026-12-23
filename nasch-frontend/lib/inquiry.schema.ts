import { z } from "zod";
import { normalisePhone } from "./auth.schema";

/** Mirrors the backend's CreateInquiryDto; error messages are keys into `messages.errors` / `messages.inquiry.errors`. */
export const TOPICS = [
  "CUSTOM_CAKE",
  "CORPORATE_GIFTING",
  "BULK_ORDER",
  "EVENT",
  "GENERAL",
] as const;

const optional = (max: number) => z.string().trim().max(max);

export const inquirySchema = z.object({
  topic: z.enum(TOPICS, { message: "required" }),
  name: z.string().trim().min(2, { message: "required" }).max(120),
  phone: z
    .string()
    .trim()
    .refine((v) => normalisePhone(v) !== null, { message: "phone" }),
  email: optional(254).refine(
    (v) => v === "" || z.email().safeParse(v).success,
    { message: "email" },
  ),
  company: optional(160),
  message: z
    .string()
    .trim()
    .min(10, { message: "messageShort" })
    .max(2000, { message: "messageLong" }),
  eventDate: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: "date",
    }),
  quantity: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,6}$/.test(v) && Number(v) >= 1), {
      message: "quantity",
    }),
  budget: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{1,9}(\.\d{1,2})?$/.test(v), {
      message: "budget",
    }),
  /** Honeypot: hidden from people, so it stays empty. */
  website: z.string(),
});
export type InquiryValues = z.infer<typeof inquirySchema>;

/** The request body: phone in the stored form, blanks left out. */
export function toInquiryBody(v: InquiryValues) {
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  return {
    topic: v.topic,
    name: v.name.trim(),
    phone: `+88${normalisePhone(v.phone)!}`,
    email: opt(v.email),
    company: opt(v.company),
    message: v.message.trim(),
    eventDate: opt(v.eventDate),
    quantity: v.quantity.trim() ? Number(v.quantity) : undefined,
    budget: opt(v.budget),
    website: opt(v.website),
  };
}
