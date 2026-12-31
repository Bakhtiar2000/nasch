/**
 * The third-party services the shop can connect (D-22). A field is either
 * plain (shown back to the owner) or secret (sealed, write-only: the API only
 * ever says whether one is set). Adding a provider is one entry here.
 */
export interface IntegrationField {
  key: string;
  label: string;
  secret?: boolean;
  /** Plain fields only: a non-secret value may be required to enable. */
  required?: boolean;
}

export interface IntegrationDef {
  key: string;
  label: string;
  fields: IntegrationField[];
}

export const INTEGRATIONS: IntegrationDef[] = [
  {
    key: 'smtp',
    label: 'Email (SMTP)',
    fields: [
      { key: 'host', label: 'Host', required: true },
      { key: 'port', label: 'Port', required: true },
      { key: 'user', label: 'Username' },
      { key: 'password', label: 'Password', secret: true },
      { key: 'from', label: 'From address', required: true },
    ],
  },
  {
    key: 'sms',
    label: 'SMS',
    fields: [
      { key: 'provider', label: 'Provider', required: true },
      { key: 'senderId', label: 'Sender ID' },
      { key: 'apiKey', label: 'API key', secret: true },
    ],
  },
  {
    key: 'sslcommerz',
    label: 'SSLCommerz',
    fields: [
      { key: 'storeId', label: 'Store ID', required: true },
      { key: 'storePassword', label: 'Store password', secret: true },
      { key: 'sandbox', label: 'Sandbox (true/false)', required: true },
    ],
  },
  {
    key: 'bkash',
    label: 'bKash',
    fields: [
      { key: 'username', label: 'Username', required: true },
      { key: 'appKey', label: 'App key', secret: true },
      { key: 'appSecret', label: 'App secret', secret: true },
      { key: 'password', label: 'Password', secret: true },
      { key: 'sandbox', label: 'Sandbox (true/false)', required: true },
    ],
  },
  {
    key: 'nagad',
    label: 'Nagad',
    fields: [
      { key: 'merchantId', label: 'Merchant ID', required: true },
      { key: 'publicKey', label: 'Gateway public key', secret: true },
      { key: 'privateKey', label: 'Merchant private key', secret: true },
      { key: 'sandbox', label: 'Sandbox (true/false)', required: true },
    ],
  },
  {
    key: 'pathao',
    label: 'Pathao courier',
    fields: [
      { key: 'clientId', label: 'Client ID', required: true },
      { key: 'clientSecret', label: 'Client secret', secret: true },
      { key: 'username', label: 'Username', required: true },
      { key: 'password', label: 'Password', secret: true },
      { key: 'storeId', label: 'Store ID', required: true },
    ],
  },
  {
    // D-93: bot checks on sign-up, password reset, sign-in codes, newsletter,
    // custom-order inquiries and guest checkout. Both keys from the
    // Cloudflare dashboard; the site key is public (the page needs it).
    key: 'turnstile',
    label: 'Cloudflare Turnstile (bot check)',
    fields: [
      { key: 'siteKey', label: 'Site key', required: true },
      { key: 'secretKey', label: 'Secret key', secret: true },
    ],
  },
  {
    key: 'steadfast',
    label: 'Steadfast courier',
    fields: [
      { key: 'apiKey', label: 'API key', secret: true },
      { key: 'secretKey', label: 'Secret key', secret: true },
    ],
  },
];

export const integrationDef = (key: string): IntegrationDef | undefined =>
  INTEGRATIONS.find((i) => i.key === key);
