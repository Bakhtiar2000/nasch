import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

// Migrations and the Prisma CLI use the DIRECT (unpooled) URL: Neon's pooler is
// transaction-mode PgBouncer and is unsafe for migrations and advisory locks.
// The running API uses DATABASE_URL (pooled) through the pg adapter.
export default defineConfig({
  schema: 'prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DIRECT_URL') },
});
