import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { assertAccountUsable } from 'src/common/account-status';
import { AuditAction, OtpPurpose } from 'src/generated/prisma';
import {
  PasswordService,
  assertPasswordAcceptable,
} from 'src/lib/password.service';
import { AuditService } from 'src/main/audit/audit.service';
import { SettingService } from 'src/main/setting/setting.service';
import { isConsoleUser } from 'src/main/team/access';
import { accessTokenTtl } from './access-token-ttl';
import {
  LOGIN_FAILURE_WINDOW_MS,
  RECOVERY_CODE_COUNT,
  generateRecoveryCode,
  hashRecoveryCode,
  loginLocked,
  normaliseRecoveryCode,
  parseIdentifier,
  refreshVerdict,
} from './auth-rules';
import {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  RequestOtpDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './auth.dto';
import { AuthRepository } from './auth.repository';
import { OtpService } from './otp.service';
import { publicUser } from './public-user';
import { TotpService } from './totp.service';

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

type Account = NonNullable<Awaited<ReturnType<AuthRepository['findUserById']>>>;

const unauthorized = (message: string) =>
  new HttpException(message, HttpStatus.UNAUTHORIZED);
/** Same words for "no such account" and "wrong password": never an oracle. */
const BAD_CREDENTIALS = 'Incorrect phone/email or password';
const BAD_CODE = 'That code is incorrect or has expired';
/**
 * Code-first sign-up (`auth.verifyPhoneAtSignUp`): the same words whether or
 * not the number already has an account, which is the point.
 */
export const SIGN_UP_CODE_MESSAGE =
  'Enter the 6-digit code we texted to your phone to finish creating your account. No code after a minute? This number may already have an account: sign in or reset your password instead.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
    private readonly otp: OtpService,
    private readonly totp: TotpService,
    private readonly audit: AuditService,
    private readonly settings: SettingService,
  ) {}

  // ---------------------------------------------------------------- register
  async register(dto: RegisterDto, meta: RequestMeta) {
    assertPasswordAcceptable(dto.password, [dto.phone, dto.email ?? '']);
    if (await this.settings.get<boolean>('auth.verifyPhoneAtSignUp'))
      return this.registerWithCode(dto, meta);
    if (await this.repository.findUserByPhone(dto.phone)) {
      throw new HttpException(
        'An account with this phone number already exists. Try signing in.',
        HttpStatus.CONFLICT,
      );
    }
    if (dto.email && (await this.repository.findUserByEmail(dto.email))) {
      throw new HttpException(
        'An account with this email already exists. Try signing in.',
        HttpStatus.CONFLICT,
      );
    }
    const user = await this.repository.createCustomer({
      fullName: dto.fullName,
      phone: dto.phone,
      email: dto.email,
      locale: dto.locale,
      passwordHash: await this.passwords.hash(dto.password),
    });
    await this.audit.record({
      action: AuditAction.CREATE,
      entityType: 'User',
      entityId: user.id,
      userId: user.id,
      summary: 'Customer account registered',
    });
    return this.start(user, meta);
  }

  /**
   * Sign-up that proves the number first (SECURITY_REVIEW 2026-12-29). The
   * first submit answers 428 for a new number and a taken one alike; only a
   * new number is texted a code, sent in the background so the answer takes
   * the same time. The second submit carries the code. Only someone who
   * proved a number is told that an email is taken.
   */
  private async registerWithCode(dto: RegisterDto, meta: RequestMeta) {
    const phone = { type: 'phone', value: dto.phone } as const;
    if (!dto.phoneCode) {
      void this.repository
        .findUserByPhone(dto.phone)
        .then((taken) =>
          taken
            ? undefined
            : this.otp.issue(phone, OtpPurpose.VERIFY_PHONE, meta.ip, {
                quiet: true,
              }),
        )
        .catch(() => this.logger.error('A sign-up code could not be issued'));
      throw new HttpException(
        SIGN_UP_CODE_MESSAGE,
        HttpStatus.PRECONDITION_REQUIRED,
      );
    }
    if (!(await this.otp.verify(phone, OtpPurpose.VERIFY_PHONE, dto.phoneCode)))
      throw new HttpException(BAD_CODE, HttpStatus.UNPROCESSABLE_ENTITY);
    if (await this.repository.findUserByPhone(dto.phone))
      throw new HttpException(
        'An account with this phone number already exists. Try signing in.',
        HttpStatus.CONFLICT,
      );
    if (dto.email && (await this.repository.findUserByEmail(dto.email)))
      throw new HttpException(
        'An account with this email already exists. Leave the email out, or sign in.',
        HttpStatus.CONFLICT,
      );
    const user = await this.repository.createCustomer({
      fullName: dto.fullName,
      phone: dto.phone,
      email: dto.email,
      locale: dto.locale,
      passwordHash: await this.passwords.hash(dto.password),
      phoneVerifiedAt: new Date(),
    });
    await this.audit.record({
      action: AuditAction.CREATE,
      entityType: 'User',
      entityId: user.id,
      userId: user.id,
      summary: 'Customer account registered (phone verified by code)',
    });
    return this.start(user, meta);
  }

  // ------------------------------------------------------------------- login
  async login(dto: LoginDto, meta: RequestMeta) {
    const id = parseIdentifier(dto.identifier);
    const since = new Date(Date.now() - LOGIN_FAILURE_WINDOW_MS);
    if (
      loginLocked(
        await this.repository.countRecentFailures(id.value, meta.ip, since),
      )
    ) {
      throw new HttpException(
        'Too many failed sign-in attempts. Please wait 15 minutes or reset your password.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user =
      id.type === 'phone'
        ? await this.repository.findUserByPhone(id.value)
        : await this.repository.findUserByEmail(id.value);
    const passwordOk = await this.passwords.compare(
      dto.password,
      user?.passwordHash,
    );
    if (!user || !user.passwordHash || !passwordOk) {
      await this.failed(
        id.value,
        user?.id ?? null,
        'bad credentials',
        meta,
        Boolean(user?.passwordHash),
      );
      throw unauthorized(BAD_CREDENTIALS);
    }
    assertAccountUsable(user.status);

    if (user.totpEnabledAt) {
      if (!dto.totpCode && !dto.recoveryCode) {
        // 422, not 401: a 401 makes the browser think the session expired.
        throw new HttpException(
          'Two-factor code required',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      if (dto.recoveryCode) {
        if (!(await this.useRecoveryCode(user.id, dto.recoveryCode))) {
          await this.failed(id.value, user.id, 'bad recovery code', meta, true);
          throw unauthorized('That recovery code is incorrect or already used');
        }
        const left = await this.repository.countRecoveryCodesLeft(user.id);
        await this.audit.record({
          action: AuditAction.LOGIN,
          entityType: 'User',
          entityId: user.id,
          userId: user.id,
          summary: `Signed in with a two-factor recovery code (${left} left)`,
        });
      } else if (!(await this.totp.check(user, dto.totpCode!))) {
        await this.failed(id.value, user.id, 'bad two-factor code', meta, true);
        throw unauthorized('That two-factor code is incorrect');
      }
    }

    await this.repository.recordLogin({
      userId: user.id,
      identifier: id.value,
      success: true,
      ...meta,
    });
    await this.repository.touchActivity(user.id);
    await this.audit.record({
      action: AuditAction.LOGIN,
      entityType: 'User',
      entityId: user.id,
      userId: user.id,
      summary: 'Signed in',
    });
    return this.start(user, meta);
  }

  private async failed(
    identifier: string,
    userId: string | null,
    reason: string,
    meta: RequestMeta,
    account: boolean,
  ) {
    await this.repository.recordLogin({
      userId,
      identifier,
      success: false,
      reason,
      ...meta,
    });
    // One audit line per account per 15 minutes, so a burst cannot flood the log.
    if (userId && account) {
      await this.audit.recordAtMostEvery(
        {
          action: AuditAction.LOGIN_FAILED,
          entityType: 'User',
          entityId: userId,
          userId,
          summary: `Failed sign-in (${reason})`,
        },
        LOGIN_FAILURE_WINDOW_MS,
      );
    }
  }

  // --------------------------------------------------------------------- OTP
  /** Always answers the same, whether or not the account exists. */
  async requestLoginOtp(dto: RequestOtpDto, meta: RequestMeta) {
    if (dto.purpose !== OtpPurpose.LOGIN) {
      throw new HttpException(
        'Only sign-in codes can be requested here',
        HttpStatus.BAD_REQUEST,
      );
    }
    const id = parseIdentifier(dto.identifier);
    const user =
      id.type === 'phone'
        ? await this.repository.findUserByPhone(id.value)
        : await this.repository.findUserByEmail(id.value);
    if (user && user.status === 'ACTIVE' && !isConsoleUser(user.role)) {
      // Quiet: a per-number refusal or a slow gateway would reveal the account.
      await this.otp.issue(id, OtpPurpose.LOGIN, meta.ip, { quiet: true });
    }
    return null;
  }

  async verifyLoginOtp(dto: VerifyOtpDto, meta: RequestMeta) {
    if (dto.purpose !== OtpPurpose.LOGIN) {
      throw new HttpException(
        'Only sign-in codes can be verified here',
        HttpStatus.BAD_REQUEST,
      );
    }
    const id = parseIdentifier(dto.identifier);
    const user =
      id.type === 'phone'
        ? await this.repository.findUserByPhone(id.value)
        : await this.repository.findUserByEmail(id.value);
    // Staff always use a password (+ two-factor): a code from a phone is not enough for the console.
    if (
      !user ||
      isConsoleUser(user.role) ||
      !(await this.otp.verify(id, OtpPurpose.LOGIN, dto.code))
    ) {
      await this.failed(
        id.value,
        user?.id ?? null,
        'bad otp',
        meta,
        Boolean(user),
      );
      throw unauthorized(BAD_CODE);
    }
    assertAccountUsable(user.status);
    // Receiving the code proves control of that channel.
    const updated = await this.repository.updateUser(
      user.id,
      id.type === 'phone'
        ? { phoneVerifiedAt: user.phoneVerifiedAt ?? new Date() }
        : { emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
    );
    await this.repository.recordLogin({
      userId: user.id,
      identifier: id.value,
      success: true,
      ...meta,
    });
    await this.repository.touchActivity(user.id);
    return this.start(updated, meta);
  }

  // ------------------------------------------- verify your own phone / email
  async requestVerification(
    userId: string,
    channel: 'phone' | 'email',
    meta: RequestMeta,
  ) {
    const user = await this.mustFind(userId);
    const value = channel === 'phone' ? user.phone : user.email;
    if (!value)
      throw new HttpException(
        `There is no ${channel} on this account`,
        HttpStatus.BAD_REQUEST,
      );
    await this.otp.issue(
      { type: channel, value },
      channel === 'phone' ? OtpPurpose.VERIFY_PHONE : OtpPurpose.VERIFY_EMAIL,
      meta.ip,
    );
    return null;
  }

  async confirmVerification(
    userId: string,
    channel: 'phone' | 'email',
    code: string,
  ) {
    const user = await this.mustFind(userId);
    const value = channel === 'phone' ? user.phone : user.email;
    if (
      !value ||
      !(await this.otp.verify(
        { type: channel, value },
        channel === 'phone' ? OtpPurpose.VERIFY_PHONE : OtpPurpose.VERIFY_EMAIL,
        code,
      ))
    ) {
      throw new HttpException(BAD_CODE, HttpStatus.BAD_REQUEST);
    }
    const updated = await this.repository.updateUser(
      user.id,
      channel === 'phone'
        ? { phoneVerifiedAt: new Date() }
        : { emailVerifiedAt: new Date() },
    );
    return publicUser(updated);
  }

  // ---------------------------------------------------------------- password
  /** Same answer for known and unknown accounts. */
  async forgotPassword(identifier: string, meta: RequestMeta) {
    const id = parseIdentifier(identifier);
    const user =
      id.type === 'phone'
        ? await this.repository.findUserByPhone(id.value)
        : await this.repository.findUserByEmail(id.value);
    if (user && user.passwordHash && user.status === 'ACTIVE') {
      await this.otp.issue(id, OtpPurpose.RESET_PASSWORD, meta.ip, {
        quiet: true,
      });
    }
    return null;
  }

  async resetPassword(dto: ResetPasswordDto) {
    const id = parseIdentifier(dto.identifier);
    const user =
      id.type === 'phone'
        ? await this.repository.findUserByPhone(id.value)
        : await this.repository.findUserByEmail(id.value);
    if (
      !user ||
      !user.passwordHash ||
      !(await this.otp.verify(id, OtpPurpose.RESET_PASSWORD, dto.code))
    ) {
      throw new HttpException(BAD_CODE, HttpStatus.BAD_REQUEST);
    }
    assertAccountUsable(user.status);
    assertPasswordAcceptable(dto.newPassword, [
      user.phone ?? '',
      user.email ?? '',
    ]);
    await this.repository.updateUser(user.id, {
      passwordHash: await this.passwords.hash(dto.newPassword),
    });
    // A reset is how a stolen session is thrown out.
    await this.repository.revokeSessionsForUser(user.id);
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: user.id,
      userId: user.id,
      summary: 'Password reset; every session signed out',
    });
    return null;
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    currentRefreshToken?: string,
  ) {
    const user = await this.mustFind(userId);
    if (
      !user.passwordHash ||
      !(await this.passwords.compare(dto.password, user.passwordHash))
    ) {
      throw new HttpException('Password is incorrect', HttpStatus.BAD_REQUEST);
    }
    assertPasswordAcceptable(dto.newPassword, [
      user.phone ?? '',
      user.email ?? '',
    ]);
    await this.repository.updateUser(user.id, {
      passwordHash: await this.passwords.hash(dto.newPassword),
    });
    const current = currentRefreshToken
      ? this.readRefreshToken(currentRefreshToken)
      : null;
    await this.repository.revokeSessionsForUser(
      user.id,
      current?.id === user.id ? current.jti : undefined,
    );
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: user.id,
      summary: 'Changed own password; other sessions signed out',
    });
    return null;
  }

  // ---------------------------------------------------------------- sessions
  async refresh(
    token: string,
  ): Promise<{ accessToken: string; refreshToken?: string }> {
    const decoded = this.readRefreshToken(token);
    const session = decoded
      ? await this.repository.findRefreshSession(decoded.jti)
      : null;
    const now = new Date();
    if (!decoded || !session || session.userId !== decoded.id)
      throw unauthorized('Invalid refresh token');

    const verdict = refreshVerdict(session, now);
    if (verdict === 'dead') throw unauthorized('Invalid refresh token');
    if (verdict === 'theft') {
      await this.repository.revokeSessionsForUser(session.userId);
      // Written although this request is refused: it is the trace of a stolen token.
      await this.audit.record(
        {
          action: AuditAction.LOGOUT,
          entityType: 'User',
          entityId: session.userId,
          userId: session.userId,
          summary:
            'A retired sign-in token was presented again; every session was signed out',
        },
        { evenIfRequestFails: true },
      );
      throw unauthorized('Invalid refresh token');
    }

    const user = await this.repository.findUserById(decoded.id);
    if (!user) throw unauthorized('Invalid refresh token');
    assertAccountUsable(user.status);

    // Only the request that retires the session gets a new refresh token; a
    // racing twin gets an access token and the browser keeps the winner's cookie.
    if (
      verdict === 'ok' &&
      (await this.repository.rotateRefreshSession(session.id, now))
    ) {
      return this.issueTokens(user, {
        ip: session.ip,
        userAgent: session.userAgent,
      });
    }
    return { accessToken: this.signAccess(user.id) };
  }

  /** Always succeeds: logging out with a dead token says nothing about the token. */
  async logout(token: string | undefined) {
    if (!token) return null;
    const claims = this.readRefreshToken(token, true);
    if (claims) {
      await this.repository.revokeRefreshSession(claims.jti);
      await this.audit.record({
        action: AuditAction.LOGOUT,
        entityType: 'User',
        entityId: claims.id,
        userId: claims.id,
        summary: 'Signed out',
      });
    }
    return null;
  }

  async logoutAll(userId: string) {
    const count = await this.repository.revokeSessionsForUser(userId);
    await this.audit.record({
      action: AuditAction.LOGOUT,
      entityType: 'User',
      entityId: userId,
      summary: `Signed out of every device (${count})`,
    });
    return null;
  }

  listSessions(userId: string) {
    return this.repository.listSessions(userId);
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.repository.findRefreshSession(sessionId);
    // Not the caller's: say nothing more than "not found".
    if (!session || session.userId !== userId)
      throw new HttpException('Session not found', HttpStatus.NOT_FOUND);
    await this.repository.revokeRefreshSession(sessionId);
    return null;
  }

  // --------------------------------------------------------------------- 2FA
  async beginTotp(userId: string) {
    const user = await this.mustFind(userId);
    if (!isConsoleUser(user.role))
      throw new HttpException(
        'Two-factor sign-in is for team members',
        HttpStatus.FORBIDDEN,
      );
    if (user.totpEnabledAt)
      throw new HttpException(
        'Two-factor sign-in is already on',
        HttpStatus.CONFLICT,
      );
    const { sealed, otpauthUrl, secret } = this.totp.newSecret(
      user.email ?? user.phone ?? user.id,
    );
    await this.repository.updateUser(user.id, { totpSecretSealed: sealed });
    return { otpauthUrl, secret };
  }

  async confirmTotp(userId: string, code: string) {
    const user = await this.mustFind(userId);
    if (user.totpEnabledAt || !(await this.totp.check(user, code))) {
      throw new HttpException('That code is incorrect', HttpStatus.BAD_REQUEST);
    }
    await this.repository.updateUser(user.id, { totpEnabledAt: new Date() });
    const recoveryCodes = await this.newRecoveryCodes(user.id);
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: user.id,
      summary: 'Two-factor sign-in turned on',
    });
    return { recoveryCodes };
  }

  /** Whether two-factor is on, and how many recovery codes are unused. */
  async twoFactorStatus(userId: string) {
    const user = await this.mustFind(userId);
    return {
      enabled: Boolean(user.totpEnabledAt),
      recoveryCodesLeft: user.totpEnabledAt
        ? await this.repository.countRecoveryCodesLeft(user.id)
        : 0,
    };
  }

  /** A fresh set of recovery codes; every earlier one stops working. */
  async regenerateRecoveryCodes(
    userId: string,
    password: string,
    code: string,
  ) {
    const user = await this.mustFind(userId);
    if (!user.totpEnabledAt)
      throw new HttpException(
        'Two-factor sign-in is not on',
        HttpStatus.CONFLICT,
      );
    if (
      !(await this.passwords.compare(password, user.passwordHash)) ||
      !(await this.secondFactorOk(user, code))
    )
      throw new HttpException(
        'Password or code is incorrect',
        HttpStatus.BAD_REQUEST,
      );
    const recoveryCodes = await this.newRecoveryCodes(user.id);
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: user.id,
      summary:
        'New two-factor recovery codes made; the old ones stopped working',
    });
    return { recoveryCodes };
  }

  /** Shown once: only their hashes are kept (D-98). */
  private async newRecoveryCodes(userId: string) {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      generateRecoveryCode(),
    );
    await this.repository.replaceRecoveryCodes(
      userId,
      codes.map((c) => hashRecoveryCode(normaliseRecoveryCode(c)!)),
    );
    return codes;
  }

  private async useRecoveryCode(userId: string, typed: string) {
    const code = normaliseRecoveryCode(typed);
    return Boolean(
      code &&
      (await this.repository.useRecoveryCode(userId, hashRecoveryCode(code))),
    );
  }

  /** A code from the app, or (for someone who lost it) an unused recovery code. */
  private async secondFactorOk(user: Account, code: string) {
    return /^\d{6}$/.test(code)
      ? this.totp.check(user, code)
      : this.useRecoveryCode(user.id, code);
  }

  /**
   * Off with the password and a code from the app or a recovery code, so a
   * lost phone is fixed by turning it off and setting it up again. Under
   * `auth.requireStaffTwoFactor` that is allowed too: the console stays shut
   * (AuthGuard → TWO_FACTOR_REQUIRED) until a new authenticator is set up.
   */
  async disableTotp(userId: string, password: string, code: string) {
    const user = await this.mustFind(userId);
    if (!user.totpEnabledAt)
      throw new HttpException(
        'Two-factor sign-in is not on',
        HttpStatus.CONFLICT,
      );
    if (
      !(await this.passwords.compare(password, user.passwordHash)) ||
      !(await this.secondFactorOk(user, code))
    ) {
      throw new HttpException(
        'Password or code is incorrect',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.repository.clearTwoFactor(user.id);
    const required =
      isConsoleUser(user.role) &&
      (await this.settings.get<boolean>('auth.requireStaffTwoFactor'));
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: user.id,
      summary: required
        ? 'Two-factor sign-in turned off; the console is closed until it is set up again'
        : 'Two-factor sign-in turned off',
    });
    return null;
  }

  // ------------------------------------------------------------------ tokens
  private async mustFind(id: string) {
    const user = await this.repository.findUserById(id);
    if (!user) throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    return user;
  }

  private async start(user: Account, meta: RequestMeta) {
    const tokens = await this.issueTokens(user, meta);
    return { ...tokens, user: publicUser(user) };
  }

  private signAccess(id: string) {
    return this.jwt.sign(
      { id },
      {
        secret: this.config.getOrThrow('ACCESS_SECRET'),
        expiresIn: accessTokenTtl(this.config) as unknown as number,
      },
    );
  }

  private async issueTokens(user: Account, meta: RequestMeta) {
    const jti = randomUUID();
    const refreshToken = this.jwt.sign(
      { id: user.id, jti },
      {
        secret: this.config.getOrThrow('REFRESH_SECRET'),
        expiresIn: (this.config.get('REFRESH_SECRET_EXPIRES_IN') ??
          '30d') as unknown as number,
      },
    );
    const { exp } = this.jwt.decode<{ exp: number }>(refreshToken);
    await this.repository.createRefreshSession({
      id: jti,
      userId: user.id,
      expiresAt: new Date(exp * 1000),
      ...meta,
    });
    return { accessToken: this.signAccess(user.id), refreshToken };
  }

  private readRefreshToken(
    token: string,
    ignoreExpiration = false,
  ): { id: string; jti: string } | null {
    try {
      const decoded = this.jwt.verify<{ id?: string; jti?: string }>(token, {
        secret: this.config.getOrThrow('REFRESH_SECRET'),
        ignoreExpiration,
      });
      // A token with no `jti` cannot be revoked, so it is not honoured.
      return decoded?.id && decoded.jti
        ? { id: decoded.id, jti: decoded.jti }
        : null;
    } catch {
      return null;
    }
  }
}
