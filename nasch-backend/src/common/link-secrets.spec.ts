import { analyticsSecret, linkKeys } from './link-secrets';
import { tokenMatches, trackingToken } from 'src/main/order/tracking-link';
import {
  unsubscribeMatches,
  unsubscribeToken,
} from 'src/main/consent/consent-rules';

const from = (env: Record<string, string>) => (name: string) => env[name];
const OLD = 'o'.repeat(40);
const NEW = 'n'.repeat(40);

describe('link secrets (R-23)', () => {
  it('signs with LINK_SECRET and still opens links signed with a previous one', () => {
    const keys = linkKeys(
      from({
        ACCESS_SECRET: 'a'.repeat(40),
        LINK_SECRET: NEW,
        LINK_SECRET_PREVIOUS: ` ${OLD} , `,
      }),
    );
    expect(keys).toEqual({ sign: NEW, verify: [NEW, OLD] });

    const sent = trackingToken(OLD, 'NSC-1001', '01712345678');
    expect(tokenMatches(keys.verify, 'NSC-1001', '01712345678', sent)).toBe(
      true,
    );
    expect(tokenMatches([NEW], 'NSC-1001', '01712345678', sent)).toBe(false);
    const mail = unsubscribeToken(OLD, 'nadia@example.com');
    expect(unsubscribeMatches(keys.verify, 'nadia@example.com', mail)).toBe(
      true,
    );
    expect(unsubscribeMatches([], 'nadia@example.com', mail)).toBe(false);
  });

  it('leaves the session secret out of links once LINK_SECRET is set', () => {
    const keys = linkKeys(
      from({ ACCESS_SECRET: 'a'.repeat(40), LINK_SECRET: NEW }),
    );
    expect(keys.verify).toEqual([NEW]);
  });

  it('falls back to ACCESS_SECRET on a developer machine', () => {
    const env = from({ ACCESS_SECRET: 'dev-secret' });
    expect(linkKeys(env)).toEqual({
      sign: 'dev-secret',
      verify: ['dev-secret'],
    });
    expect(analyticsSecret(env)).toBe('dev-secret');
    expect(
      analyticsSecret(from({ ACCESS_SECRET: 'x', ANALYTICS_SECRET: ' y ' })),
    ).toBe('y');
    expect(linkKeys(from({}))).toEqual({ sign: '', verify: [] });
  });
});
