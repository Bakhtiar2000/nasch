import { environmentProblems } from './env.validation';

const base = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  ACCESS_SECRET: 'a',
  REFRESH_SECRET: 'b',
  SETTINGS_ENCRYPTION_KEY: 'k',
  BCRYPT_SALT_ROUNDS: '10',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'b',
  S3_ACCESS_KEY: 'a',
  S3_SECRET_KEY: 's',
};

describe('environmentProblems', () => {
  it('accepts a complete local environment', () => {
    expect(environmentProblems(base)).toEqual([]);
  });

  it('leaves METRICS_TOKEN optional but refuses a short one', () => {
    expect(environmentProblems({ ...base, METRICS_TOKEN: 'short' })).toEqual([
      'METRICS_TOKEN must be at least 32 characters',
    ]);
    expect(
      environmentProblems({ ...base, METRICS_TOKEN: 'x'.repeat(32) }),
    ).toEqual([]);
  });

  it('leaves INDEXNOW_KEY optional but refuses a malformed one (D-85)', () => {
    expect(
      environmentProblems({ ...base, INDEXNOW_KEY: 'a1b2c3d4e5f6' }),
    ).toEqual([]);
    expect(environmentProblems({ ...base, INDEXNOW_KEY: 'bad key' })).toEqual([
      'INDEXNOW_KEY must be 8 to 128 letters, digits or hyphens',
    ]);
  });

  it('takes the storefront revalidation URL and secret together, the secret long', () => {
    const url = 'http://web:3000/api/revalidate';
    const secret = 's'.repeat(32);
    expect(
      environmentProblems({
        ...base,
        REVALIDATE_URL: url,
        REVALIDATE_SECRET: secret,
      }),
    ).toEqual([]);
    expect(environmentProblems({ ...base, REVALIDATE_URL: url })).toEqual([
      'REVALIDATE_URL and REVALIDATE_SECRET are set together or not at all',
    ]);
    expect(
      environmentProblems({
        ...base,
        REVALIDATE_URL: url,
        REVALIDATE_SECRET: 'short',
      }),
    ).toEqual(['REVALIDATE_SECRET must be at least 32 characters']);
    expect(
      environmentProblems({
        ...base,
        REVALIDATE_URL: 'web',
        REVALIDATE_SECRET: secret,
      }),
    ).toHaveLength(1);
  });

  it('takes RUN_SCHEDULERS as true or false only', () => {
    expect(environmentProblems({ ...base, RUN_SCHEDULERS: 'FALSE' })).toEqual(
      [],
    );
    expect(environmentProblems({ ...base, RUN_SCHEDULERS: 'no' })).toEqual([
      'RUN_SCHEDULERS must be true or false',
    ]);
  });

  it('wants real-strength passwords and signing secrets once deployed', () => {
    const deployed = {
      ...base,
      NODE_ENV: 'production',
      ACCESS_SECRET: 'a'.repeat(32),
      REFRESH_SECRET: 'b'.repeat(32),
      LINK_SECRET: 'l'.repeat(32),
      ANALYTICS_SECRET: 'n'.repeat(32),
      BCRYPT_SALT_ROUNDS: '12',
    };
    const extra = (p: string[]) =>
      p.filter((x) => /BCRYPT|_SECRET must be at least/.test(x));
    expect(extra(environmentProblems(deployed))).toEqual([]);
    expect(
      extra(environmentProblems({ ...deployed, BCRYPT_SALT_ROUNDS: '10' })),
    ).toEqual([
      'BCRYPT_SALT_ROUNDS must be at least 12 outside development and test',
    ]);
    expect(
      extra(environmentProblems({ ...deployed, ACCESS_SECRET: 'short' })),
    ).toEqual([
      'ACCESS_SECRET must be at least 32 characters outside development and test',
    ]);
    expect(
      extra(environmentProblems({ ...deployed, LINK_SECRET: 'short' })),
    ).toEqual([
      'LINK_SECRET must be at least 32 characters outside development and test',
    ]);
    // Tests keep their fast, short values.
    expect(
      extra(environmentProblems({ ...base, BCRYPT_SALT_ROUNDS: '4' })),
    ).toEqual([]);
  });

  it('keeps link and analytics keys apart from the session secrets (R-23)', () => {
    const deployed = {
      ...base,
      NODE_ENV: 'production',
      API_URL: 'https://api.nasch.example',
      FRONTEND_URL: 'https://nasch.example',
      ACCESS_SECRET: 'a'.repeat(32),
      REFRESH_SECRET: 'b'.repeat(32),
      BCRYPT_SALT_ROUNDS: '12',
    };
    expect(environmentProblems(deployed)).toEqual([
      'LINK_SECRET is not set (only development and test may fall back to ACCESS_SECRET)',
      'ANALYTICS_SECRET is not set (only development and test may fall back to ACCESS_SECRET)',
    ]);
    expect(
      environmentProblems({
        ...deployed,
        LINK_SECRET: 'a'.repeat(32),
        ANALYTICS_SECRET: 'a'.repeat(32),
      }),
    ).toEqual([
      'LINK_SECRET must differ from ACCESS_SECRET',
      'ANALYTICS_SECRET must differ from ACCESS_SECRET',
    ]);
    expect(
      environmentProblems({
        ...deployed,
        LINK_SECRET: 'l'.repeat(32),
        ANALYTICS_SECRET: 'l'.repeat(32),
      }),
    ).toEqual(['ANALYTICS_SECRET must differ from LINK_SECRET']);
    expect(
      environmentProblems({
        ...deployed,
        LINK_SECRET: 'l'.repeat(32),
        ANALYTICS_SECRET: 'n'.repeat(32),
      }),
    ).toEqual([]);
    // Locally both may be left out (they fall back to ACCESS_SECRET).
    expect(environmentProblems(base)).toEqual([]);
  });
});
