import { z } from "zod";
import { normalisePhone } from "./auth.schema";

/** Mirrors the backend's CheckoutDto; the backend is the authority. */
const phone = z
  .string()
  .trim()
  .refine((v) => normalisePhone(v) !== null, { message: "phone" });

export const GIFT_MESSAGE_MAX = 300;

const fields = z.object({
  customerName: z.string().trim().min(2, { message: "required" }).max(80),
  customerPhone: phone,
  customerEmail: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === "" || z.string().email().safeParse(v).success, {
      message: "email",
    }),
  divisionId: z.string().min(1, { message: "required" }),
  districtId: z.string().min(1, { message: "required" }),
  thanaId: z.string().min(1, { message: "required" }),
  line1: z.string().trim().min(3, { message: "required" }).max(200),
  area: z.string().trim().max(80),
  landmark: z.string().trim().max(120),
  postalCode: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}$/.test(v), { message: "postalCode" }),
  couponCode: z.string().trim().max(32),
  deliveryDate: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: "required",
    }),
  notes: z.string().trim().max(500),
  // M-67 (D-99): a gift goes to someone else, with a printed card.
  isGift: z.boolean(),
  recipientName: z.string().trim().max(80),
  recipientPhone: z.string().trim(),
  giftMessage: z
    .string()
    .trim()
    .max(GIFT_MESSAGE_MAX, { message: "giftMessage" }),
  giftFrom: z.string().trim().max(60),
});

export const checkoutSchema = fields.superRefine((v, ctx) => {
  if (!v.isGift) return;
  if (v.recipientName.length < 2)
    ctx.addIssue({
      code: "custom",
      path: ["recipientName"],
      message: "required",
    });
  if (normalisePhone(v.recipientPhone) === null)
    ctx.addIssue({
      code: "custom",
      path: ["recipientPhone"],
      message: "phone",
    });
});

export type CheckoutValues = z.infer<typeof checkoutSchema>;

/** Blank values for a new checkout form. */
export const EMPTY_GIFT = {
  isGift: false,
  recipientName: "",
  recipientPhone: "",
  giftMessage: "",
  giftFrom: "",
};

/** The request body: phones in the form the API stores; blanks left out. */
export function toCheckoutBody(v: CheckoutValues) {
  const local = normalisePhone(v.customerPhone)!;
  const e164 = `+88${local}`;
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  // A gift is delivered to the recipient; the customer still gets the messages.
  const recipient = v.isGift
    ? {
        name: v.recipientName.trim(),
        phone: `+88${normalisePhone(v.recipientPhone)!}`,
      }
    : { name: v.customerName.trim(), phone: e164 };
  return {
    customerName: v.customerName.trim(),
    customerPhone: e164,
    customerEmail: opt(v.customerEmail),
    address: {
      recipientName: recipient.name,
      phone: recipient.phone,
      thanaId: v.thanaId,
      line1: v.line1.trim(),
      area: opt(v.area),
      landmark: opt(v.landmark),
      postalCode: opt(v.postalCode),
    },
    paymentMethod: "COD" as const,
    couponCode: opt(v.couponCode),
    deliveryDate: opt(v.deliveryDate),
    notes: opt(v.notes),
    gift: v.isGift
      ? { message: opt(v.giftMessage), from: opt(v.giftFrom) }
      : undefined,
  };
}
