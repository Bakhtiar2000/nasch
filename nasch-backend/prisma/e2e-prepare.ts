/**
 * Prepares the LOCAL e2e database: creates it if missing, applies migrations,
 * seeds reference data + roles + a known owner. Refuses any non-localhost host
 * (`qa-guard`) — e2e writes, so it must never touch Neon.
 */
import 'dotenv/config';
import { execSync } from 'node:child_process';
import { Client } from 'pg';
import { assertLocalDatabase } from '../src/common/qa-guard';

export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgresql://nasch:nasch@localhost:5433/nasch_e2e';

async function main() {
  assertLocalDatabase(E2E_DATABASE_URL, process.env.QA_ALLOW_DB_HOST);
  const url = new URL(E2E_DATABASE_URL);
  const name = url.pathname.slice(1);
  const admin = new Client({ connectionString: E2E_DATABASE_URL.replace(`/${name}`, '/postgres') });
  await admin.connect();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${name}"`);
  await admin.end();

  const env = {
    ...process.env,
    DATABASE_URL: E2E_DATABASE_URL,
    DIRECT_URL: E2E_DATABASE_URL,
    SEED_OWNER_EMAIL: 'owner@e2e.nasch.local',
    SEED_OWNER_PASSWORD: 'E2e-Owner-Pass-1!',
    SEED_OWNER_PHONE: '01700000001',
  };
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env });
  execSync('npx ts-node -r tsconfig-paths/register prisma/seed.ts', { stdio: 'inherit', env });
  // Every e2e request comes from 127.0.0.1: without this, codes from earlier
  // runs would count towards today's per-connection cap (auth.textedCodesPerIpPerDay).
  const db = new Client({ connectionString: E2E_DATABASE_URL });
  await db.connect();
  await db.query('DELETE FROM otp_challenges');
  await db.end();
}
void main();
