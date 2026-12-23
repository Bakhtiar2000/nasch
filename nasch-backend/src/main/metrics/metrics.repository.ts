import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

export interface OutboxStats {
  pending: number;
  failed: number;
  /** When the longest-waiting message that is due was due; null if none is. */
  oldestDueAt: Date | null;
}

@Injectable()
export class MetricsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The notification outbox at a glance. Every query filters on `status`, so
   * each one uses the `(status, nextAttemptAt)` index and costs the same no
   * matter how many sent messages the table holds.
   */
  async outbox(now: Date): Promise<OutboxStats> {
    const [pending, failed, due] = await Promise.all([
      this.prisma.notification.count({ where: { status: 'PENDING' } }),
      this.prisma.notification.count({ where: { status: 'FAILED' } }),
      this.prisma.notification.aggregate({
        where: { status: 'PENDING', nextAttemptAt: { lte: now } },
        _min: { nextAttemptAt: true },
      }),
    ]);
    return { pending, failed, oldestDueAt: due._min.nextAttemptAt };
  }
}
