import { isLocalEnvironment } from './environment';

describe('isLocalEnvironment', () => {
  it.each(['development', 'test'])('is true for %s', (env) => {
    expect(isLocalEnvironment(env)).toBe(true);
  });

  // The relaxed defaults (a non-Secure refresh cookie, /docs published) used to
  // apply whenever NODE_ENV was not exactly "production".
  it.each([undefined, '', 'production', 'staging', 'Production', 'dev'])(
    'is false for %p',
    (env) => {
      expect(isLocalEnvironment(env)).toBe(false);
    },
  );
});
