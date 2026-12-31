import type { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PasswordService, assertPasswordAcceptable } from './password.service';

const service = (rounds: string) =>
  new PasswordService({
    get: (name: string) => (name === 'BCRYPT_SALT_ROUNDS' ? rounds : undefined),
  } as unknown as ConfigService);

describe('PasswordService', () => {
  it('compares a missing hash against a dummy of the same cost as real hashes', async () => {
    const passwords = service('5');
    expect(await passwords.compare('anything-at-all', null)).toBe(false);
    const dummy = await (
      passwords as unknown as { dummyHash(): Promise<string> }
    ).dummyHash();
    // A cheaper dummy answers unknown accounts faster: a timing oracle.
    expect(bcrypt.getRounds(dummy)).toBe(5);
    expect(bcrypt.getRounds(await passwords.hash('x'))).toBe(5);
  });

  it('accepts the right password and refuses a wrong one', async () => {
    const passwords = service('4');
    const hash = await passwords.hash('Correct-Horse-9');
    expect(await passwords.compare('Correct-Horse-9', hash)).toBe(true);
    expect(await passwords.compare('Wrong-Horse-9', hash)).toBe(false);
  });
});

describe('assertPasswordAcceptable', () => {
  it('refuses short, common and identifier-containing passwords', () => {
    expect(() => assertPasswordAcceptable('short')).toThrow();
    expect(() => assertPasswordAcceptable('password1')).toThrow();
    expect(() =>
      assertPasswordAcceptable('x01712345678x', ['01712345678']),
    ).toThrow();
    expect(() => assertPasswordAcceptable('A-Fine-Pass-42')).not.toThrow();
  });
});
