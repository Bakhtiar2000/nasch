import { redactUrl } from './redact';

describe('redactUrl', () => {
  it('leaves an ordinary path alone', () => {
    expect(redactUrl('/product/abc-123')).toBe('/product/abc-123');
  });

  describe('a platform invoice pay link (D-27)', () => {
    it('redacts the token on the invoice read and the pay call', () => {
      expect(redactUrl('/platform/public/invoices/Zm9vYmFyLXNlY3JldA')).toBe(
        '/platform/public/invoices/<redacted>',
      );
      expect(
        redactUrl('/platform/public/invoices/Zm9vYmFyLXNlY3JldA/pay'),
      ).toBe('/platform/public/invoices/<redacted>/pay');
    });

    it('in an absolute URL too', () => {
      expect(
        redactUrl('https://api.example.com/platform/public/invoices/abc123'),
      ).toBe('https://api.example.com/platform/public/invoices/<redacted>');
    });

    it("leaves the console's own invoice routes readable", () => {
      expect(redactUrl('/platform/invoices/0d2c-uuid')).toBe(
        '/platform/invoices/0d2c-uuid',
      );
    });

    it("redacts bKash's callback signature", () => {
      expect(
        redactUrl(
          '/platform/billing/bkash/callback?paymentID=P1&signature=s3cr3t',
        ),
      ).toBe(
        '/platform/billing/bkash/callback?paymentID=P1&signature=<redacted>',
      );
    });
  });

  describe('the guest cart token', () => {
    // `GET /cart/guest/:guestToken` is a bearer secret in a URL (F-26). Until
    // that finding is fixed, the least we can do is not write it down.
    it('redacts the token segment', () => {
      expect(redactUrl('/cart/guest/9f3c-secret-token')).toBe(
        '/cart/guest/<redacted>',
      );
    });

    it('redacts it on the nested route too, keeping the rest of the path', () => {
      expect(redactUrl('/cart/guest/9f3c-secret-token/items/item-1')).toBe(
        '/cart/guest/<redacted>/items/item-1',
      );
    });

    it('leaves the collection route alone when no token follows', () => {
      // POST /cart/guest carries the token in the body, not the path.
      expect(redactUrl('/cart/guest')).toBe('/cart/guest');
    });

    it('keeps the token-minting sub-route readable — it is a name, not a value', () => {
      // POST /cart/guest/token mints a token. Redacting the literal would hide
      // an event worth seeing in an access log and conceal nothing.
      expect(redactUrl('/cart/guest/token')).toBe('/cart/guest/token');
    });

    it('does not redact a lookalike that is not the guest cart route', () => {
      expect(redactUrl('/order/guest/lookup')).toBe('/order/guest/lookup');
    });
  });

  describe('query strings', () => {
    it('redacts values whose key names a secret, and keeps the key', () => {
      expect(redactUrl('/x?token=abc&page=2')).toBe(
        '/x?token=<redacted>&page=2',
      );
    });

    it('matches the key case-insensitively and by substring', () => {
      expect(redactUrl('/x?guestToken=abc&val_id=v1')).toBe(
        '/x?guestToken=<redacted>&val_id=<redacted>',
      );
    });

    it('leaves ordinary filters readable — the log is still worth reading', () => {
      expect(redactUrl('/product?searchTerm=shoe&page=2&limit=10')).toBe(
        '/product?searchTerm=shoe&page=2&limit=10',
      );
    });
  });

  describe('absolute URLs', () => {
    // The prefixes are matched from the first path segment, so an absolute URL
    // used to fall through untouched: the segments of an https:// string begin
    // 'https:' and the hostname, and ['cart','guest'] never matched at index 0.
    // Harmless while every caller passed req.originalUrl; reachable the moment
    // error reporting started collecting a full URL, and silent when it broke.
    it('redacts a token in an absolute URL, not just a path', () => {
      expect(redactUrl('https://api.example.com/cart/guest/tok-1')).toBe(
        'https://api.example.com/cart/guest/<redacted>',
      );
    });

    it('keeps the origin intact, including a port', () => {
      expect(redactUrl('http://localhost:5000/cart/guest/tok-2')).toBe(
        'http://localhost:5000/cart/guest/<redacted>',
      );
    });

    it('still redacts query secrets on an absolute URL', () => {
      expect(
        redactUrl('https://api.example.com/payment?val_id=v1&page=2'),
      ).toBe('https://api.example.com/payment?val_id=<redacted>&page=2');
    });

    it('leaves the public sub-route readable through an origin too', () => {
      expect(redactUrl('https://api.example.com/cart/guest/token')).toBe(
        'https://api.example.com/cart/guest/token',
      );
    });

    it('handles an origin with no path', () => {
      expect(redactUrl('https://api.example.com')).toBe(
        'https://api.example.com/',
      );
    });
  });
});
