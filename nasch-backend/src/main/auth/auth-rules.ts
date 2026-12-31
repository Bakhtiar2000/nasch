import { HttpException, HttpStatus } from '@nestjs/common';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { normaliseBdPhone } from 'src/common/bd-phone';

/** Pure rules for sign-in and one-time codes, so each is pinned by a test without Nest. */

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
/** At most this many codes to one target in `OTP_WINDOW_MS`. */
export const OTP_MAX_PER_WINDOW = 3;
export const OTP_WINDOW_MS = 10 * 60_000;
export const OTP_RESEND_COOLDOWN_MS = 30_000;

/**
 * Failed sign-ins within the window before an identifier is locked out **for
 * the connection they came from**. Counting per identifier alone let anyone
 * lock a known staff email out with eight wrong passwords (SECURITY_REVIEW
 * 2026-12-29); the owner's own connection keeps working.
 */
export const LOGIN_FAILURE_LIMIT = 8;
/**
 * Failed sign-ins for one identifier from every connection together: the
 * bound on a guesser spreading over many addresses. Each connection gives at
 * most `LOGIN_FAILURE_LIMIT`, so locking someone out this way takes several.
 */
export const LOGIN_FAILURE_LIMIT_ANY_IP = 40;
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;

/** The window of the per-connection cap on texted codes. */
export const TEXTED_CODE_DAY_MS = 24 * 60 * 60_000;

/** Whether a connection's failures, or everyone's, have reached the lockout. */
export function loginLocked(failures: { fromIp: number; total: number }) {
  return (
    failures.fromIp >= LOGIN_FAILURE_LIMIT ||
    failures.total >= LOGIN_FAILURE_LIMIT_ANY_IP
  );
}

// ---- two-factor recovery codes (D-98) ----------------------------------------

export const RECOVERY_CODE_COUNT = 10;
/** No 0/O, 1/I/L: a code is read off paper. 31 symbols. */
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const RECOVERY_LENGTH = 16; // ~79 bits: too many to guess, so SHA-256 at rest is enough

/** `XXXX-XXXX-XXXX-XXXX`, from the CSPRNG. */
export function generateRecoveryCode() {
  let raw = '';
  for (let i = 0; i < RECOVERY_LENGTH; i++)
    raw += RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)];
  return raw.match(/.{4}/g)!.join('-');
}

/** What was typed, upper-cased without spaces or dashes; null when it cannot be a code. */
export function normaliseRecoveryCode(typed: string): string | null {
  const raw = typed.replace(/[\s-]/g, '').toUpperCase();
  if (raw.length !== RECOVERY_LENGTH) return null;
  for (const ch of raw) if (!RECOVERY_ALPHABET.includes(ch)) return null;
  return raw;
}

/** The stored form of a recovery code (normalised first, so dashes do not matter). */
export const hashRecoveryCode = (normalised: string) =>
  createHash('sha256').update(`recovery:${normalised}`).digest('hex');

export const REFRESH_ROTATION_GRACE_MS = 30_000;

export type Identifier =
  { type: 'phone'; value: string } | { type: 'email'; value: string };

/** What someone typed into "phone or email", normalised; a 400 when it is neither. */
export function parseIdentifier(raw: unknown): Identifier {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text.includes('@')) {
    const value = text.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      throw new HttpException(
        'Enter a valid email address',
        HttpStatus.BAD_REQUEST,
      );
    }
    return { type: 'email', value };
  }
  const phone = normaliseBdPhone(text);
  if (!phone) {
    throw new HttpException(
      'Enter a valid Bangladesh mobile number or an email address',
      HttpStatus.BAD_REQUEST,
    );
  }
  return { type: 'phone', value: phone };
}

export const targetOf = (id: Identifier) => id.value;

/** Six digits, from the CSPRNG (never Math.random). */
export const generateOtp = () =>
  String(randomInt(0, 1_000_000)).padStart(6, '0');

/** The code is bound to its challenge id, so equal codes hash differently. */
export function hashOtp(challengeId: string, code: string) {
  return createHash('sha256').update(`${challengeId}:${code}`).digest('hex');
}

export function otpMatches(
  challengeId: string,
  code: string,
  storedHash: string,
) {
  const a = Buffer.from(hashOtp(challengeId, code));
  const b = Buffer.from(storedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** SHA-256 of a mailed token; only the digest is stored. */
export const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export interface OtpState {
  expiresAt: Date;
  consumedAt: Date | null;
  attempts: number;
}

/** Why a challenge cannot be used now, or null when it can. */
export function otpProblem(
  challenge: OtpState,
  now: Date,
): 'expired' | 'used' | 'locked' | null {
  if (challenge.consumedAt) return 'used';
  if (challenge.expiresAt <= now) return 'expired';
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) return 'locked';
  return null;
}

export function canSendOtp(
  recent: { createdAt: Date }[],
  now: Date,
): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const inWindow = recent.filter(
    (c) => now.getTime() - c.createdAt.getTime() < OTP_WINDOW_MS,
  );
  const newest = inWindow.reduce<Date | null>(
    (latest, c) => (!latest || c.createdAt > latest ? c.createdAt : latest),
    null,
  );
  if (newest && now.getTime() - newest.getTime() < OTP_RESEND_COOLDOWN_MS) {
    return {
      ok: false,
      retryAfterSeconds: Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (now.getTime() - newest.getTime())) / 1000,
      ),
    };
  }
  if (inWindow.length >= OTP_MAX_PER_WINDOW) {
    const oldest = inWindow.reduce(
      (a, c) => (c.createdAt < a ? c.createdAt : a),
      inWindow[0].createdAt,
    );
    return {
      ok: false,
      retryAfterSeconds: Math.ceil(
        (OTP_WINDOW_MS - (now.getTime() - oldest.getTime())) / 1000,
      ),
    };
  }
  return { ok: true };
}

/** What a refresh presented after rotation means (Xecom D-23). */
export function refreshVerdict(
  session: { revokedAt: Date | null; replacedAt: Date | null; expiresAt: Date },
  now: Date,
): 'ok' | 'racing-tab' | 'theft' | 'dead' {
  if (session.expiresAt <= now) return 'dead';
  if (!session.revokedAt) return 'ok';
  if (!session.replacedAt) return 'dead'; // explicitly revoked (logout)
  return now.getTime() - session.replacedAt.getTime() <=
    REFRESH_ROTATION_GRACE_MS
    ? 'racing-tab'
    : 'theft';
}
