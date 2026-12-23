/**
 * Prepares the LOCAL database the browser suite (nasch-frontend/e2e, M-99) runs
 * against: dropped and created afresh, migrated, reference data + a known owner,
 * then the development catalogue. A fresh database every run, because the suite
 * places orders and moves stock and its expectations start from the seed.
 *
 * Refuses a non-local host (`qa-guard`) and any database whose name does not end
 * in `_ui`, so it can never drop a database anyone else uses.
 */
import 'dotenv/config';
import { execSync } from 'node:child_process';
import { Client } from 'pg';
import { assertLocalDatabase } from '../src/common/qa-guard';

export const UI_DATABASE_URL =
  process.env.UI_DATABASE_URL ??
  'postgresql://nasch:nasch@localhost:5433/nasch_ui';
export const UI_OWNER = {
  email: 'owner@ui.nasch.local',
  password: 'Ui-Owner-Pass-1!',
};

async function main() {
  assertLocalDatabase(UI_DATABASE_URL, process.env.QA_ALLOW_DB_HOST);
  if (process.env.NODE_ENV === 'production')
    throw new Error('ui:prepare refuses to run in production');
  const url = new URL(UI_DATABASE_URL);
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_ui$/.test(name))
    throw new Error(
      `ui:prepare only recreates a database named *_ui, not "${name}"`,
    );

  url.pathname = '/postgres';
  const admin = new Client({ connectionString: url.toString() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${name}"`);
  await admin.end();

  const env = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: UI_DATABASE_URL,
    DIRECT_URL: UI_DATABASE_URL,
    SEED_OWNER_EMAIL: UI_OWNER.email,
    SEED_OWNER_PASSWORD: UI_OWNER.password,
    SEED_OWNER_PHONE: '01700000009',
    BCRYPT_SALT_ROUNDS: '4',
  };
  const run = (cmd: string) => execSync(cmd, { stdio: 'inherit', env });
  run('npx prisma migrate deploy');
  run('npx ts-node -r tsconfig-paths/register prisma/seed.ts');
  run('npx ts-node -r tsconfig-paths/register prisma/seed-dev.ts');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
