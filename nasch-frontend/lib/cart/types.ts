export type LineProblem = "UNAVAILABLE" | "OUT_OF_STOCK" | "REDUCED";

export interface CartLine {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  variantLabel: string | null;
  sku: string;
  imageUrl: string | null;
  unitPrice: string;
  compareAtPrice: string | null;
  quantity: number;
  lineTotal: string;
  stock: number | null;
  madeToOrder: boolean;
  problem: LineProblem | null;
}

export interface Cart {
  token: string | null;
  guestTokenRetired: boolean;
  lines: CartLine[];
  itemCount: number;
  subtotal: string;
  canCheckout: boolean;
  adjusted?: boolean;
}

export interface Quote {
  currency: string;
  lines: CartLine[];
  subtotal: string;
  discountTotal: string;
  deliveryFee: string;
  total: string;
  coupon: { applied: boolean; code: string; message: string | null } | null;
  canCheckout: boolean;
  needsDeliveryDate: boolean;
  /** Dhaka calendar days the kitchen can still make this basket for. */
  deliveryDates: string[];
}

export interface OrderItem {
  id: string;
  productName: string;
  variantName: string | null;
  sku: string;
  imageUrl: string | null;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

export interface OrderView {
  id: string;
  orderNumber: string;
  /** M-67 (D-99): a gift, its card message and the name it is from. */
  isGift?: boolean;
  giftMessage?: string | null;
  giftFrom?: string | null;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  currency: string;
  subtotal: string;
  discountTotal: string;
  deliveryFee: string;
  total: string;
  couponCode: string | null;
  deliveryDate: string | null;
  customerName: string;
  customerPhone: string;
  shippingAddress: {
    recipientName: string;
    phone: string;
    area: string | null;
    line1: string;
    landmark: string | null;
    postalCode: string | null;
  };
  placedAt: string;
  items: OrderItem[];
  events: { type: string; toStatus: string | null; createdAt: string }[];
}

export interface Place {
  id: string;
  name: string;
}

export interface ReturnView {
  id: string;
  orderId: string;
  status: "REQUESTED" | "APPROVED" | "REJECTED" | "RECEIVED" | "COMPLETED";
  reason: string;
  note: string | null;
  decisionNote: string | null;
  openedByStaff: boolean;
  refundDelivery: boolean;
  createdAt: string;
  items: {
    id: string;
    orderItemId: string;
    quantity: number;
    restocked: boolean;
  }[];
  refunds?: {
    id: string;
    amount: string;
    method: string;
    reference: string | null;
    status: string;
    createdAt: string;
  }[];
}
