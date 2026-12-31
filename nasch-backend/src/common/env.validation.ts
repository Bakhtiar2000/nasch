import { isIndexNowKey } from 'src/main/indexnow/indexnow';
import { isLocalEnvironment } from './environment';

/**
 * The environment, checked once at boot (`ConfigModule.forRoot({ validate })`).
 *
 * Before this, a missing variable surfaced wherever it was first read: a
 * missing `RESET_SECRET` was a 500 on the first password reset, a missing
 * `BCRYPT_SALT_ROUNDS` was a 500 on the first registration, and a missing
 * `FRONTEND_URL` was no error at all — every email and gateway return quietly
 * linked to `http://localhost:3000`. A deployment that is going to fail should
 * fail before it takes traffic, with every problem named at once.
 *
 * What is checked is deliberately narrow: presence of what the API cannot run
 * without, and the *shape* of what it parses. Policy that already lives beside
 * its reader stays there — a unit-less access lifetime still warns rather than
 * fails (F-64), and an unset platform secret still leaves the shop trading
 * (D-27).
 */

/** Read on every request or at startup; nothing works without them. */
const ALWAYS_REQUIRED = [
  'DATABASE_URL',
  'ACCESS_SECRET',
  'REFRESH_SECRET',
  'SETTINGS_ENCRYPTION_KEY',
  'BCRYPT_SALT_ROUNDS',
  'S3_ENDPOINT',
  'S3_BUCKET',
  'S3_ACCESS_KEY',
  'S3_SECRET_KEY',
] as const;

/**
 * Required everywhere but a developer's machine or a test run. Unset, both
 * fall back to localhost — right locally, and silently wrong anywhere else:
 * receipts, reset links and gateway returns would all point at `localhost`.
 */
const REQUIRED_OUTSIDE_LOCAL = ['API_URL', 'FRONTEND_URL'] as const;

/**
 * Keys kept apart from the session secrets (R-23, common/link-secrets.ts):
 * links sent by SMS and email, and analytics visitor keys. Locally an unset
 * one falls back to ACCESS_SECRET; anywhere else it must be its own value, or
 * rotating the session secret would void every link already sent.
 */
const SEPARATE_SECRETS = ['LINK_SECRET', 'ANALYTICS_SECRET'] as const;

/** Whole numbers, 0 or more. For the sweeps, 0 means "off". */
const NON_NEGATIVE_INTEGERS = [
  'PORT',
  'TRUST_PROXY',
  'SMTP_PORT',
  'ORDER_UNPAID_EXPIRY_MINUTES',
  'AUDIT_RETENTION_DAYS',
  'NOTIFICATION_OUTBOX_INTERVAL_SECONDS',
  'MAX_IN_FLIGHT',
  'DATABASE_POOL_MAX',
] as const;

/** Byte limits: a positive whole number, or the default applies. */
const POSITIVE_INTEGERS = [
  'UPLOAD_MAX_IMAGE_BYTES',
  'UPLOAD_MAX_VIDEO_BYTES',
  'UPLOAD_MAX_DOCUMENT_BYTES',
  'UPLOAD_MAX_ATTACHMENT_BYTES',
] as const;

/** Absolute http(s) URLs. */
const URLS = [
  'API_URL',
  'FRONTEND_URL',
  'S3_ENDPOINT',
  'S3_PUBLIC_URL',
  'REDIS_URL',
  'REVALIDATE_URL',
] as const;

/** bcrypt's own bounds. Below 4 it throws; above 31 it cannot represent. */
const BCRYPT_MIN = 4;
const BCRYPT_MAX = 31;
/** What SECURITY.md promises for real passwords; tests may go lower for speed. */
const BCRYPT_MIN_DEPLOYED = 12;
/**
 * The token signing secrets outside development and test. A short HMAC key
 * can be guessed offline from one captured token, and then any token forged.
 */
const SIGNING_SECRETS = ['ACCESS_SECRET', 'REFRESH_SECRET'] as const;
const SIGNING_SECRET_MIN = 32;

type Environment = Record<string, unknown>;

function valueOf(env: Environment, name: string): string | undefined {
  const raw = env[name];
  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined;
  const text = String(raw).trim();
  return text === '' ? undefined : text;
}

function isWholeNumber(text: string): boolean {
  return /^\d+$/.test(text);
}

function isUrl(text: string, protocols: readonly string[]): boolean {
  try {
    return protocols.includes(new URL(text).protocol);
  } catch {
    return false;
  }
}

/** Every problem with the environment, in a stable order; empty when it is fine. */
export function environmentProblems(env: Environment): string[] {
  const problems: string[] = [];
  const local = isLocalEnvironment(valueOf(env, 'NODE_ENV'));

  for (const name of ALWAYS_REQUIRED) {
    if (valueOf(env, name) === undefined) problems.push(`${name} is not set`);
  }
  if (!local) {
    for (const name of REQUIRED_OUTSIDE_LOCAL) {
      if (valueOf(env, name) === undefined) {
        problems.push(
          `${name} is not set (only development and test may default it to localhost)`,
        );
      }
    }
  }

  for (const name of NON_NEGATIVE_INTEGERS) {
    const value = valueOf(env, name);
    if (value !== undefined && !isWholeNumber(value)) {
      problems.push(`${name} must be a whole number, got "${value}"`);
    }
  }
  for (const name of POSITIVE_INTEGERS) {
    const value = valueOf(env, name);
    if (value !== undefined && (!isWholeNumber(value) || Number(value) === 0)) {
      problems.push(`${name} must be a positive whole number of bytes`);
    }
  }

  const rounds = valueOf(env, 'BCRYPT_SALT_ROUNDS');
  if (
    rounds !== undefined &&
    (!isWholeNumber(rounds) ||
      Number(rounds) < BCRYPT_MIN ||
      Number(rounds) > BCRYPT_MAX)
  ) {
    problems.push(
      `BCRYPT_SALT_ROUNDS must be a whole number from ${BCRYPT_MIN} to ${BCRYPT_MAX}`,
    );
  } else if (
    !local &&
    rounds !== undefined &&
    Number(rounds) < BCRYPT_MIN_DEPLOYED
  ) {
    problems.push(
      `BCRYPT_SALT_ROUNDS must be at least ${BCRYPT_MIN_DEPLOYED} outside development and test`,
    );
  }
  if (!local)
    for (const name of SIGNING_SECRETS) {
      const value = valueOf(env, name);
      if (value !== undefined && value.length < SIGNING_SECRET_MIN)
        problems.push(
          `${name} must be at least ${SIGNING_SECRET_MIN} characters outside development and test`,
        );
    }

  const database = valueOf(env, 'DATABASE_URL');
  if (
    database !== undefined &&
    !isUrl(database, ['postgres:', 'postgresql:'])
  ) {
    problems.push('DATABASE_URL must be a postgres:// or postgresql:// URL');
  }
  for (const name of URLS) {
    const value = valueOf(env, name);
    const protocols =
      name === 'REDIS_URL' ? ['redis:', 'rediss:'] : ['http:', 'https:'];
    if (value !== undefined && !isUrl(value, protocols)) {
      problems.push(
        `${name} must be an absolute ${protocols.map((p) => p.replace(':', '')).join(' or ')} URL`,
      );
    }
  }

  // IndexNow (D-85): optional, but a malformed key would be refused by every
  // engine on each run, silently.
  const indexNowKey = valueOf(env, 'INDEXNOW_KEY');
  if (indexNowKey !== undefined && !isIndexNowKey(indexNowKey))
    problems.push('INDEXNOW_KEY must be 8 to 128 letters, digits or hyphens');

  if (
    valueOf(env, 'ACCESS_SECRET') !== undefined &&
    valueOf(env, 'ACCESS_SECRET') === valueOf(env, 'REFRESH_SECRET')
  ) {
    problems.push('REFRESH_SECRET must differ from ACCESS_SECRET');
  }

  for (const name of SEPARATE_SECRETS) {
    const value = valueOf(env, name);
    if (value === undefined) {
      if (!local)
        problems.push(
          `${name} is not set (only development and test may fall back to ACCESS_SECRET)`,
        );
      continue;
    }
    if (!local && value.length < SIGNING_SECRET_MIN)
      problems.push(
        `${name} must be at least ${SIGNING_SECRET_MIN} characters outside development and test`,
      );
    // Against every secret listed before it, so each equal pair is named once.
    const earlier = [...SIGNING_SECRETS, ...SEPARATE_SECRETS];
    const same = earlier
      .slice(0, earlier.indexOf(name))
      .find((other) => valueOf(env, other) === value);
    if (same) problems.push(`${name} must differ from ${same}`);
  }

  // Optional (unset: no /metrics route). When set, a guessable token would
  // open the process's internals to anyone, so it must be long.
  const metricsToken = valueOf(env, 'METRICS_TOKEN');
  if (metricsToken !== undefined && metricsToken.length < 32) {
    problems.push('METRICS_TOKEN must be at least 32 characters');
  }

  // Optional (unset: the storefront's cache just expires on its own). Anyone
  // holding it can make the storefront drop its cache, so it must be long, and
  // it is useless without the URL it is sent to.
  const revalidateSecret = valueOf(env, 'REVALIDATE_SECRET');
  if (revalidateSecret !== undefined && revalidateSecret.length < 32) {
    problems.push('REVALIDATE_SECRET must be at least 32 characters');
  }
  if (!revalidateSecret !== !valueOf(env, 'REVALIDATE_URL')) {
    problems.push(
      'REVALIDATE_URL and REVALIDATE_SECRET are set together or not at all',
    );
  }

  const schedulers = valueOf(env, 'RUN_SCHEDULERS');
  if (schedulers !== undefined && !/^(true|false)$/i.test(schedulers)) {
    problems.push('RUN_SCHEDULERS must be true or false');
  }

  const sampleRate = valueOf(env, 'SENTRY_TRACES_SAMPLE_RATE');
  if (sampleRate !== undefined) {
    const rate = Number(sampleRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      problems.push('SENTRY_TRACES_SAMPLE_RATE must be a number from 0 to 1');
    }
  }

  return problems;
}

/**
 * `ConfigModule`'s `validate` hook: returns the environment unchanged, or
 * throws once with every problem listed, so a deployment is fixed in one pass
 * rather than one restart per missing variable.
 */
export function validateEnvironment(env: Environment): Environment {
  const problems = environmentProblems(env);
  if (problems.length > 0) {
    throw new Error(
      `The environment is not valid — the API will not start:\n${problems
        .map((problem) => `  - ${problem}`)
        .join('\n')}\nSee nasch-backend/.env.example.`,
    );
  }
  return env;
}
