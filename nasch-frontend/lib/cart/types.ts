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
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  currency: string;
  subtotal: string;
  discountTotal: string;
  deliveryFee: string;
  total: string;
  couponCode: string | null;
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
  nameBn: string | null;
}
