import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { MailService } from 'src/lib/mail.service';
import { SmsService } from 'src/lib/sms.service';
import { OtpPurpose } from 'src/generated/prisma';
import { AuthRepository } from './auth.repository';
import {
  OTP_TTL_MS,
  OTP_WINDOW_MS,
  TEXTED_CODE_DAY_MS,
  canSendOtp,
  generateOtp,
  hashOtp,
  otpMatches,
  otpProblem,
  type Identifier,
} from './auth-rules';
import { retryAfterMessage } from 'src/common/throttle';
import { otpCodes } from 'src/common/metrics';
import { SettingService } from 'src/main/setting/setting.service';

const COPY: Record<OtpPurpose, string> = {
  LOGIN: 'sign in',
  VERIFY_PHONE: 'verify your phone',
  VERIFY_EMAIL: 'verify your email',
  RESET_PASSWORD: 'reset your password',
  CONFIRM_ORDER: 'confirm your order',
};

/**
 * One-time codes: issued per (target, purpose), hashed at rest, five tries,
 * five minutes, consumed once. Sending is rate-limited per target here, per
 * IP per minute by the throttler, and per IP per day for texts here
 * (`auth.textedCodesPerIpPerDay`: SMS pumping). The caller decides whether to
 * *reveal* a refusal (never for an unknown account — an enumeration oracle).
 */
export const TEXTED_CODE_CAP_MESSAGE =
  'Too many codes have been texted from this connection today. Please try again tomorrow, or sign in with your password.';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly sms: SmsService,
    private readonly mail: MailService,
    private readonly settings: SettingService,
  ) {}

  /**
   * Issues and sends a code. `quiet` is for the public flows whose answer must
   * not depend on whether the account exists (sign-in code, password reset):
   * an unknown account never reaches here, so a 429 from the per-target limit,
   * or the extra time of waiting on the SMS/mail gateway, would say "this
   * account exists" (SECURITY_REVIEW 2026-12-29). Quietly, a refusal is
   * swallowed and the message is sent without holding the response.
   */
  async issue(
    target: Identifier,
    purpose: OtpPurpose,
    ip: string | null,
    { quiet = false }: { quiet?: boolean } = {},
  ) {
    const now = new Date();
    const recent = await this.repository.recentOtps(
      target.value,
      purpose,
      new Date(now.getTime() - OTP_WINDOW_MS),
    );
    const verdict = canSendOtp(recent, now);
    if (!verdict.ok) {
      if (quiet) return;
      throw new HttpException(
        retryAfterMessage(verdict.retryAfterSeconds),
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const channel = target.type === 'phone' ? 'sms' : 'email';
    if (channel === 'sms' && ip && (await this.ipCapped(ip, now))) {
      otpCodes.inc({ channel, purpose, result: 'ip_capped' });
      if (quiet) return;
      throw new HttpException(
        TEXTED_CODE_CAP_MESSAGE,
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
    otpCodes.inc({ channel, purpose, result: 'sent' });

    const text = `NASCH: your code to ${COPY[purpose]} is ${code}. It is valid for 5 minutes. Do not share it.`;
    const sending =
      target.type === 'phone'
        ? this.sms.send(target.value, text)
        : this.mail.send(target.value, 'Your NASCH code', text);
    if (!quiet) return sending;
    // Not the gateway's error text: it can name the recipient.
    sending.catch(() =>
      this.logger.error(`A ${purpose} code could not be sent (${target.type})`),
    );
  }

  /** Whether this connection has had its day's texted codes. */
  private async ipCapped(ip: string, now: Date) {
    const cap = await this.settings.get<number>('auth.textedCodesPerIpPerDay');
    const sent = await this.repository.countTextedCodesFromIp(
      ip,
      new Date(now.getTime() - TEXTED_CODE_DAY_MS),
    );
    return sent >= cap;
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
