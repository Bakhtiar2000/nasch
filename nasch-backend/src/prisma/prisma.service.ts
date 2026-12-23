import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from 'src/generated/prisma';

/**
 * Columns no query returns unless it asks for them (a variant's `cost` is what
 * the shop paid; once it exists it must be omitted everywhere, with the one
 * console query that needs it opting back in with `omit: { cost: false }`).
 * Exported so a test can pin it. `ProductVariant` arrives in Phase 2; the
 * entry is added with the model.
 */
export const GLOBAL_OMIT = {
  // Cost price never leaves the database unless the admin product editor asks.
  productVariant: { costPrice: true },
} as const;

/**
 * Pool size for this process (`DATABASE_POOL_MAX`, default 10, node-postgres's
 * own default). In the M-47 load tests the pool was never the limit (30 did
 * no better than 10; the database's CPU was), so raise it only with evidence.
 * Keep instances × pool under what the database allows; Neon's pooled
 * endpoint takes far more client connections than its direct one.
 */
export function poolOptions(env: Record<string, string | undefined>) {
  const max = Number(env.DATABASE_POOL_MAX);
  return Number.isInteger(max) && max > 0 ? { max } : {};
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnApplicationShutdown
{
  constructor() {
    super({
      // Pooled URL at runtime (Neon's PgBouncer). Migrations use DIRECT_URL.
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL!,
        ...poolOptions(process.env),
      }),
      omit: GLOBAL_OMIT,
    });
  }

  /**
   * Close the pool when the application closes — the last shutdown phase, so
   * work that finishes during `beforeApplicationShutdown` (the notification
   * outbox's in-flight sends) still has the database.
   */
  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
