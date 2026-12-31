import { plausibleToken, readVerdict } from './bot-check';

describe('bot check verdicts (D-93)', () => {
  it('passes on success and refuses a clear no', () => {
    expect(readVerdict(200, { success: true })).toBe('passed');
    expect(
      readVerdict(200, {
        success: false,
        'error-codes': ['invalid-input-response'],
      }),
    ).toBe('refused');
    expect(
      readVerdict(200, {
        success: false,
        'error-codes': ['timeout-or-duplicate'],
      }),
    ).toBe('refused');
  });

  it('lets requests through when Cloudflare cannot answer or we are misconfigured', () => {
    expect(readVerdict(503, null)).toBe('unavailable');
    expect(readVerdict(200, 'oops')).toBe('unavailable');
    expect(readVerdict(200, {})).toBe('unavailable');
    expect(
      readVerdict(200, {
        success: false,
        'error-codes': ['invalid-input-secret'],
      }),
    ).toBe('unavailable');
  });

  it('accepts only a plausible token', () => {
    expect(plausibleToken('abc')).toBe(true);
    expect(plausibleToken('')).toBe(false);
    expect(plausibleToken('x'.repeat(2049))).toBe(false);
    expect(plausibleToken(undefined)).toBe(false);
  });
});
