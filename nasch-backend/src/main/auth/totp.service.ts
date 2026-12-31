import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { SecretBox } from 'src/lib/secret-box';
import { AuthRepository } from './auth.repository';
import { generateTotpSecret, otpauthUri, totpStep } from './totp';

/** TOTP second factor for staff. The secret is sealed with the settings key (AES-GCM). */
@Injectable()
export class TotpService {
  constructor(
    private readonly box: SecretBox,
    private readonly repository: AuthRepository,
  ) {}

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

  /**
   * True when `code` is right for this user's secret **and** its time step is
   * later than any step accepted before. A code is good once: someone who
   * watched it typed (or replays a captured request) within its 90-second
   * window gets nothing (SECURITY_REVIEW 2026-12-29).
   */
  async check(
    user: { id: string; totpSecretSealed: string | null | undefined },
    code: string,
  ): Promise<boolean> {
    if (!user.totpSecretSealed) return false;
    let step: number | null;
    try {
      step = totpStep(this.box.decrypt(user.totpSecretSealed), code);
    } catch {
      return false;
    }
    if (step === null) return false;
    return this.repository.claimTotpStep(user.id, step);
  }
}
