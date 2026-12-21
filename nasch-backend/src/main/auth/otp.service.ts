import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { MailService } from 'src/lib/mail.service';
import { SmsService } from 'src/lib/sms.service';
import { OtpPurpose } from 'src/generated/prisma';
import { AuthRepository } from './auth.repository';
import {
  OTP_TTL_MS,
  OTP_WINDOW_MS,
  canSendOtp,
  generateOtp,
  hashOtp,
  otpMatches,
  otpProblem,
  type Identifier,
} from './auth-rules';
import { retryAfterMessage } from 'src/common/throttle';

const COPY: Record<OtpPurpose, string> = {
  LOGIN: 'sign in',
  VERIFY_PHONE: 'verify your phone',
  VERIFY_EMAIL: 'verify your email',
  RESET_PASSWORD: 'reset your password',
};

/**
 * One-time codes: issued per (target, purpose), hashed at rest, five tries,
 * five minutes, consumed once. Sending is rate-limited per target here and per
 * IP by the throttler; the caller decides whether to *reveal* a refusal
 * (never for an unknown account — that is an enumeration oracle).
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly sms: SmsService,
    private readonly mail: MailService,
  ) {}

  async issue(target: Identifier, purpose: OtpPurpose, ip: string | null) {
    const now = new Date();
    const recent = await this.repository.recentOtps(
      target.value,
      purpose,
      new Date(now.getTime() - OTP_WINDOW_MS),
    );
    const verdict = canSendOtp(recent, now);
    if (!verdict.ok) {
      throw new HttpException(
        retryAfterMessage(verdict.retryAfterSeconds),
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = generateOtp();
    const id = randomUUID();
    await this.repository.createOtp({
      id,
      purpose,
      target: target.value,
      codeHash: hashOtp(id, code),
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      ip,
    });

    const text = `NASCH: your code to ${COPY[purpose]} is ${code}. It is valid for 5 minutes. Do not share it.`;
    if (target.type === 'phone') await this.sms.send(target.value, text);
    else await this.mail.send(target.value, 'Your NASCH code', text);
  }

  /** Returns true when the code was right (and is now spent). Never throws for a wrong code. */
  async verify(
    target: Identifier,
    purpose: OtpPurpose,
    code: string,
  ): Promise<boolean> {
    const challenge = await this.repository.latestOtp(target.value, purpose);
    if (!challenge || otpProblem(challenge, new Date())) return false;
    if (!otpMatches(challenge.id, code, challenge.codeHash)) {
      await this.repository.bumpOtpAttempts(challenge.id);
      return false;
    }
    return this.repository.consumeOtp(challenge.id);
  }
}
