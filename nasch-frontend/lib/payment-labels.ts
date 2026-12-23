/**
 * How the console and the printed invoice name payment and refund methods.
 * Brand spellings (bKash, SSLCommerz) and plain words, not upper-case enums
 * lower-cased ("Cod", "Bkash manual").
 */
const METHODS: Record<string, string> = {
  COD: "Cash on delivery",
  SSLCOMMERZ: "SSLCommerz",
  BKASH: "bKash",
  NAGAD: "Nagad",
  CASH: "Cash",
  BKASH_MANUAL: "bKash (sent by hand)",
  NAGAD_MANUAL: "Nagad (sent by hand)",
  BANK_TRANSFER: "Bank transfer",
  GATEWAY: "Payment gateway",
};

export const methodLabel = (method: string): string =>
  METHODS[method] ??
  method.charAt(0) + method.slice(1).toLowerCase().replace(/_/g, " ");
