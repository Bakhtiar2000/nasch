import type { Request } from 'express';
import { assertSameOrigin } from './same-origin';

const req = (origin?: string) => ({ get: () => origin }) as unknown as Request;
const env = { FRONTEND_URL: 'https://nasch.example/' } as NodeJS.ProcessEnv;

describe('assertSameOrigin', () => {
  it('lets our own origin through, with or without a trailing slash', () => {
    expect(() =>
      assertSameOrigin(req('https://nasch.example'), env),
    ).not.toThrow();
    expect(() =>
      assertSameOrigin(req('https://nasch.example/'), env),
    ).not.toThrow();
  });
  it('lets a request with no Origin through (not a browser)', () => {
    expect(() => assertSameOrigin(req(undefined), env)).not.toThrow();
  });
  it('refuses a foreign origin', () => {
    expect(() => assertSameOrigin(req('https://evil.example'), env)).toThrow(
      'Cross-site request refused',
    );
  });
});
