import type { ErrorEvent } from '@sentry/nestjs';
import { scrubEvent, sentryEnabled } from './sentry';
import { REDACTED } from './common/redact';

describe('sentryEnabled', () => {
  it('is off when no DSN is set — the state of every environment today', () => {
    expect(sentryEnabled({})).toBe(false);
  });

  it('is off for an empty or whitespace DSN', () => {
    // A platform that sets every declared variable to '' is common enough that
    // "present" is the wrong test; "has a value" is the right one.
    expect(sentryEnabled({ SENTRY_DSN: '' })).toBe(false);
    expect(sentryEnabled({ SENTRY_DSN: '   ' })).toBe(false);
  });

  it('is on once a DSN has a value', () => {
    expect(
      sentryEnabled({ SENTRY_DSN: 'https://k@o.ingest.sentry.io/1' }),
    ).toBe(true);
  });
});

describe('scrubEvent', () => {
  it('drops the request body, however it was collected', () => {
    // Passwords, reset tokens and gateway payloads all travel in bodies. No
    // allow-list of "safe" endpoints stays correct as routes are added, so the
    // body never leaves the process at all.
    const event = {
      request: {
        data: { password: 'hunter2', val_id: 'secret' },
        cookies: { refreshToken: 'abc' },
        headers: { authorization: 'Bearer abc' },
      },
    } as unknown as ErrorEvent;

    const out = scrubEvent(event);

    expect(out.request?.data).toBeUndefined();
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.headers).toBeUndefined();
  });

  it('scrubs the guest cart token out of the URL (F-26)', () => {
    // The whole reason redactUrl exists: this path carries a bearer token.
    // Reported unscrubbed it would come to rest in a third party's storage.
    const event = {
      request: { url: 'https://api.example.com/cart/guest/abc-123-secret' },
    } as unknown as ErrorEvent;

    const out = scrubEvent(event);

    expect(out.request?.url).toContain(REDACTED);
    expect(out.request?.url).not.toContain('abc-123-secret');
  });

  it('drops query_string, which would otherwise undo the URL scrub', () => {
    const event = {
      request: {
        url: 'https://api.example.com/payment?val_id=live-secret',
        query_string: 'val_id=live-secret',
      },
    } as unknown as ErrorEvent;

    const out = scrubEvent(event);

    expect(out.request?.query_string).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain('live-secret');
  });

  it('scrubs URLs inside breadcrumbs too', () => {
    // Breadcrumbs record outgoing HTTP calls, so they carry URLs by design —
    // scrubbing only `request.url` would leave the same token one level down.
    const event = {
      breadcrumbs: [
        { data: { url: 'https://api.example.com/cart/guest/tok-999' } },
        { data: {} },
        {},
      ],
    } as unknown as ErrorEvent;

    const out = scrubEvent(event);

    expect(out.breadcrumbs?.[0].data?.url).toContain(REDACTED);
    expect(JSON.stringify(out)).not.toContain('tok-999');
  });

  it('scrubs the transaction name', () => {
    const event = {
      transaction: 'GET /cart/guest/tok-555',
    } as unknown as ErrorEvent;

    expect(scrubEvent(event).transaction).not.toContain('tok-555');
  });

  it('leaves an event with nothing to scrub alone', () => {
    const event = { message: 'boom' } as unknown as ErrorEvent;

    expect(scrubEvent(event)).toEqual({ message: 'boom' });
  });

  it('keeps the readable part of a path — a scrub nobody can read is not used', () => {
    // `POST /cart/guest/token` mints a token; "token" there is the route name,
    // not a value, and redacting it would hide exactly the event an operator
    // wants to see.
    const event = {
      request: { url: 'https://api.example.com/cart/guest/token' },
    } as unknown as ErrorEvent;

    expect(scrubEvent(event).request?.url).toContain('/cart/guest/token');
  });
});
