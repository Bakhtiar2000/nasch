import { assertLocalDatabase } from './qa-guard';

describe('assertLocalDatabase', () => {
  it.each([
    'postgresql://xecom:xecom@localhost:5434/xecom_qa',
    'postgresql://xecom:xecom@127.0.0.1:5434/xecom_qa',
    'postgresql://xecom:xecom@[::1]:5434/xecom_qa',
  ])('accepts a local database: %s', (url) => {
    expect(() => assertLocalDatabase(url)).not.toThrow();
  });

  it('refuses a Neon-style host', () => {
    expect(() =>
      assertLocalDatabase(
        'postgres://owner:secret@ep-green-tree-a1y6hf2c-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
      ),
    ).toThrow(/Refusing to run a destructive QA script/);
  });

  it('refuses a host that merely contains "localhost"', () => {
    expect(() =>
      assertLocalDatabase('postgresql://u:p@localhost.evil.example/db'),
    ).toThrow(/Refusing/);
  });

  it('refuses when DATABASE_URL is missing', () => {
    expect(() => assertLocalDatabase(undefined)).toThrow(/not set/);
  });

  it('never echoes a malformed URL, which would print its password', () => {
    let message = '';
    try {
      assertLocalDatabase('not a url with p4ssw0rd');
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/not a valid URL/);
    expect(message).not.toContain('p4ssw0rd');
  });

  it('allows exactly the host named by the override, and no other', () => {
    const url = 'postgresql://u:p@qa-db.internal:5432/db';
    expect(assertLocalDatabase(url, 'qa-db.internal')).toBe('qa-db.internal');
    expect(() => assertLocalDatabase(url, 'qa-db')).toThrow(/Refusing/);
  });
});
