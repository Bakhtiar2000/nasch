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
});
