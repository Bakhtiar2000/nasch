import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  otpauthUri,
  totpCode,
  totpStep,
  verifyTotp,
} from './totp';

// RFC 6238 appendix B: SHA-1, secret "12345678901234567890", 8 digits.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('TOTP (RFC 6238)', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ])('matches the RFC vector at t=%i', (time, expected) => {
    expect(totpCode(RFC_SECRET, time, 8)).toBe(expected);
  });

  it('round-trips base32', () => {
    const bytes = Buffer.from('nasch totp secret');
    expect(base32Decode(base32Encode(bytes)).equals(bytes)).toBe(true);
  });

  it('accepts the current code and one step of drift, no more', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000;
    const code = totpCode(secret, now);
    expect(verifyTotp(secret, code, now)).toBe(true);
    expect(verifyTotp(secret, code, now + 30)).toBe(true);
    expect(verifyTotp(secret, code, now + 90)).toBe(false);
  });

  it('names the step a code belongs to, so a used step can be refused', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_025;
    const step = Math.floor(now / 30);
    expect(totpStep(secret, totpCode(secret, now), now)).toBe(step);
    // One step of drift either side reports that step, not the current one.
    expect(totpStep(secret, totpCode(secret, now - 30), now)).toBe(step - 1);
    expect(totpStep(secret, totpCode(secret, now + 30), now)).toBe(step + 1);
    expect(totpStep(secret, totpCode(secret, now + 90), now)).toBeNull();
    expect(totpStep(secret, 'abcdef', now)).toBeNull();
  });

  it('refuses malformed codes', () => {
    const secret = generateTotpSecret();
    for (const bad of ['', '12345', '1234567', 'abcdef'])
      expect(verifyTotp(secret, bad)).toBe(false);
  });

  it('builds an otpauth URI', () => {
    expect(otpauthUri('ABC', 'a@b.c')).toBe(
      'otpauth://totp/NASCH:a%40b.c?secret=ABC&issuer=NASCH',
    );
  });
});
