import {
  LOGIN_FAILURE_LIMIT,
  LOGIN_FAILURE_LIMIT_ANY_IP,
  RECOVERY_CODE_COUNT,
  generateRecoveryCode,
  hashRecoveryCode,
  loginLocked,
  normaliseRecoveryCode,
} from './auth-rules';

describe('loginLocked (SECURITY_REVIEW 2026-12-29)', () => {
  it('locks the connection that made the failures', () => {
    expect(loginLocked({ fromIp: LOGIN_FAILURE_LIMIT - 1, total: 7 })).toBe(
      false,
    );
    expect(loginLocked({ fromIp: LOGIN_FAILURE_LIMIT, total: 8 })).toBe(true);
  });

  it("does not lock the owner's own connection for someone else's failures", () => {
    expect(loginLocked({ fromIp: 0, total: LOGIN_FAILURE_LIMIT * 3 })).toBe(
      false,
    );
  });

  it('still bounds a guesser spread over many connections', () => {
    expect(loginLocked({ fromIp: 0, total: LOGIN_FAILURE_LIMIT_ANY_IP })).toBe(
      true,
    );
  });
});

describe('two-factor recovery codes (D-98)', () => {
  it('makes readable XXXX-XXXX-XXXX-XXXX codes without look-alike characters', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateRecoveryCode();
      expect(code).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
      expect(code).not.toMatch(/[01ILO]/);
    }
  });

  it('does not repeat itself', () => {
    const codes = new Set(
      Array.from({ length: RECOVERY_CODE_COUNT * 20 }, generateRecoveryCode),
    );
    expect(codes.size).toBe(RECOVERY_CODE_COUNT * 20);
  });

  it('accepts a code typed in lower case, with spaces or without dashes', () => {
    const code = generateRecoveryCode();
    const raw = code.replace(/-/g, '');
    expect(normaliseRecoveryCode(code)).toBe(raw);
    expect(normaliseRecoveryCode(raw.toLowerCase())).toBe(raw);
    expect(normaliseRecoveryCode(` ${code.replace(/-/g, ' ')} `)).toBe(raw);
    expect(hashRecoveryCode(normaliseRecoveryCode(code)!)).toBe(
      hashRecoveryCode(raw),
    );
  });

  it('refuses what cannot be a code (wrong length, a six-digit app code, look-alikes)', () => {
    expect(normaliseRecoveryCode('123456')).toBeNull();
    expect(normaliseRecoveryCode('ABCD-EFGH-JKMN')).toBeNull();
    expect(normaliseRecoveryCode('ABCD-EFGH-JKMN-PQR0')).toBeNull();
  });
});
