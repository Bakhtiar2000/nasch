import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

/** Passwords everyone tries first. Deliberately short: length does the work. */
const COMMON = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'qwertyui',
  'qwerty123',
  'iloveyou',
  '11111111',
  '00000000',
  'abcd1234',
  'nasch123',
  '01711111111',
  'admin123',
  'welcome1',
]);

export const PASSWORD_MIN = 8;

/** Throws a 400 explaining what is wrong; returns when the password is acceptable. */
export function assertPasswordAcceptable(
  password: string,
  identifiers: string[] = [],
) {
  if (password.length < PASSWORD_MIN) {
    throw new HttpException(
      `Password must be at least ${PASSWORD_MIN} characters`,
      HttpStatus.BAD_REQUEST,
    );
  }
  const lower = password.toLowerCase();
  if (
    COMMON.has(lower) ||
    identifiers.some((i) => i && lower.includes(i.toLowerCase()))
  ) {
    throw new HttpException(
      'That password is too easy to guess. Please choose another.',
      HttpStatus.BAD_REQUEST,
    );
  }
}

@Injectable()
export class PasswordService {
  constructor(private readonly config: ConfigService) {
    // Made at boot, so the first unknown-account sign-in is not the slow one.
    void this.dummyHash();
  }

  private rounds() {
    return Number(this.config.get('BCRYPT_SALT_ROUNDS') ?? 12);
  }

  hash(password: string) {
    return bcrypt.hash(password, this.rounds());
  }

  async compare(password: string, hash: string | null | undefined) {
    // Compare against a real-looking hash when the account has none, so a
    // missing password costs the same time as a wrong one. The dummy must use
    // the cost real hashes use: at a lower cost an unknown account answered
    // about four times faster, which told anyone timing the sign-in that an
    // account exists (SECURITY_REVIEW 2026-12-29).
    return bcrypt.compare(password, hash ?? (await this.dummyHash()));
  }

  private dummy: Promise<string> | null = null;
  private dummyHash() {
    return (this.dummy ??= bcrypt.hash('nasch-timing-dummy', this.rounds()));
  }
}
