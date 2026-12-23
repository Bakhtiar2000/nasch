import {
  confirmUrl,
  consentSubject,
  hashToken,
  isGranted,
  newToken,
  unsubscribeMatches,
  unsubscribeToken,
  unsubscribeUrl,
} from './consent-rules';

describe('consentSubject', () => {
  it('stores emails lower-case and phones as E.164', () => {
    expect(consentSubject('EMAIL', ' Nadia@Example.COM ')).toBe(
      'nadia@example.com',
    );
    expect(consentSubject('SMS', '01712-345678')).toBe('+8801712345678');
    expect(consentSubject('EMAIL', 'not-an-email')).toBeNull();
    expect(consentSubject('SMS', '12345')).toBeNull();
  });
});

describe('isGranted', () => {
  it('needs a latest row that grants', () => {
    expect(isGranted(null)).toBe(false);
    expect(isGranted({ status: 'WITHDRAWN' })).toBe(false);
    expect(isGranted({ status: 'GRANTED' })).toBe(true);
  });
});

describe('tokens', () => {
  it('stores only a hash of the confirmation token', () => {
    const t = newToken();
    expect(t.length).toBeGreaterThanOrEqual(32);
    expect(hashToken(t)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken(t)).not.toContain(t);
  });
  it('signs unsubscribe links per address, case-insensitively', () => {
    const t = unsubscribeToken('secret', 'Nadia@Example.com');
    expect(unsubscribeMatches(['secret'], 'nadia@example.com', t)).toBe(true);
    expect(unsubscribeMatches(['secret'], 'rafiq@example.com', t)).toBe(false);
    expect(unsubscribeMatches(['other'], 'nadia@example.com', t)).toBe(false);
    expect(unsubscribeMatches(['secret'], 'nadia@example.com', 'short')).toBe(
      false,
    );
  });
  it('builds storefront links, Bengali unprefixed', () => {
    expect(confirmUrl('https://nasch.example/', 'bn', 'abc')).toBe(
      'https://nasch.example/newsletter/confirm?t=abc',
    );
    expect(
      unsubscribeUrl('https://nasch.example', 'en', 'a+b@x.com', 't'),
    ).toBe(
      'https://nasch.example/en/newsletter/unsubscribe?e=a%2Bb%40x.com&t=t',
    );
  });
});
