import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { SecretBox } from 'src/lib/secret-box';
import { generateTotpSecret, otpauthUri, verifyTotp } from './totp';

/** TOTP second factor for staff. The secret is sealed with the settings key (AES-GCM). */
@Injectable()
export class TotpService {
  constructor(private readonly box: SecretBox) {}

  newSecret(label: string) {
    if (!this.box.available) {
      throw new HttpException(
        'Two-factor sign-in needs SETTINGS_ENCRYPTION_KEY to be set',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const secret = generateTotpSecret();
    return {
      sealed: this.box.encrypt(secret),
      otpauthUrl: otpauthUri(secret, label),
      secret,
    };
  }

  check(sealed: string | null | undefined, code: string): Promise<boolean> {
    if (!sealed) return Promise.resolve(false);
    try {
      return Promise.resolve(verifyTotp(this.box.decrypt(sealed), code));
    } catch {
      return Promise.resolve(false);
    }
  }
}
