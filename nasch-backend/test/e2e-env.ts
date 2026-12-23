import { assertLocalDatabase } from '../src/common/qa-guard';

/**
 * The environment the e2e suite boots the real `AppModule` in. It runs against
 * the LOCAL e2e database (`npm run e2e:prepare`) and writes to it, so the same
 * guard as the seeds refuses any host but localhost. `.env` may point anywhere;
 * nothing here may. Values set before `ConfigModule` reads `.env` win, because
 * dotenv never overrides a variable that is already set.
 */
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://nasch:nasch@localhost:5433/nasch_e2e';
assertLocalDatabase(DATABASE_URL, process.env.QA_ALLOW_DB_HOST);

const forced: Record<string, string> = {
  NODE_ENV: 'test',
  DATABASE_URL,
  DIRECT_URL: DATABASE_URL,
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1026',
  FRONTEND_URL: 'http://localhost:3000',
  // No background sweeps and no shared Redis state between runs.
  REDIS_URL: '',
  THROTTLE_DISABLED: 'true',
  // The outbox sweeper is driven by the tests, not a timer.
  NOTIFICATIONS_SWEEP: 'off',
};
for (const [key, value] of Object.entries(forced)) process.env[key] = value;

const defaults: Record<string, string> = {
  ACCESS_SECRET: 'e2e-access-secret-0123456789abcdef0123',
  REFRESH_SECRET: 'e2e-refresh-secret-0123456789abcdef012',
  LINK_SECRET: 'e2e-link-secret-0123456789abcdef0123456',
  ANALYTICS_SECRET: 'e2e-analytics-secret-0123456789abcdef01',
  SETTINGS_ENCRYPTION_KEY: 'e2e-settings-encryption-key-0123456789abcdef',
  BCRYPT_SALT_ROUNDS: '4',
  S3_ENDPOINT: 'http://localhost:9100',
  S3_BUCKET: 'nasch-public',
  S3_PRIVATE_BUCKET: 'nasch-private',
  S3_ACCESS_KEY: 'nasch-minio',
  S3_SECRET_KEY: 'nasch-minio-secret',
};
for (const [key, value] of Object.entries(defaults)) process.env[key] ??= value;
