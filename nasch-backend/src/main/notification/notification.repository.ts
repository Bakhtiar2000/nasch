import { Injectable } from '@nestjs/common';
import { Prisma, type NotificationStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class NotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Insert unless this (thing, event, channel) was already queued. */
  async enqueue(data: Prisma.NotificationUncheckedCreateInput) {
    const r = await this.prisma.notification.createMany({
      data,
      skipDuplicates: true,
    });
    return r.count === 1;
  }

  /**
   * Claim due rows for sending. `SKIP LOCKED` lets two API instances sweep at
   * once without sending a message twice; the claim pushes `nextAttemptAt`
   * out so a crash mid-send retries rather than loses it.
   */
  claimDue(limit: number, now: Date, leaseMs: number) {
    return this.prisma.$queryRaw<
      {
        id: string;
        channel: 'EMAIL' | 'SMS';
        recipient: string;
        template: string;
        locale: 'bn' | 'en';
        data: Prisma.JsonValue;
        attempts: number;
      }[]
    >`
      UPDATE "notifications" SET "nextAttemptAt" = ${new Date(now.getTime() + leaseMs)}
      WHERE "id" IN (
        SELECT "id" FROM "notifications"
        WHERE "status" = 'PENDING' AND "nextAttemptAt" <= ${now}
        ORDER BY "nextAttemptAt" LIMIT ${limit}
        FOR UPDATE SKIP LOCKED)
      RETURNING "id", "channel", "recipient", "template", "locale", "data", "attempts"`;
  }

  markSent(id: string, now: Date) {
    return this.prisma.notification.update({
      where: { id },
      data: { status: 'SENT', sentAt: now, lastError: null },
    });
  }

  markFailed(
    id: string,
    attempts: number,
    error: string,
    retryAt: Date | null,
  ) {
    return this.prisma.notification.update({
      where: { id },
      data: {
        attempts,
        lastError: error.slice(0, 300),
        ...(retryAt
          ? { nextAttemptAt: retryAt }
          : { status: 'FAILED' as NotificationStatus }),
      },
    });
  }

  list(status: NotificationStatus | undefined, take: number) {
    return this.prisma.notification.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  retry(id: string) {
    return this.prisma.notification.updateMany({
      where: { id, status: 'FAILED' },
      data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date() },
    });
  }

  /**
   * Retention: sent and given-up messages older than `cutoff` are deleted
   * (their bodies hold names, phone numbers and order details). Pending ones
   * are never touched, however old. Freed dedupe keys cannot cause a repeat:
   * every key names a one-time event (an order status, a reminder row, a
   * subscription moment, a token).
   */
  async purgeBefore(cutoff: Date) {
    const r = await this.prisma.notification.deleteMany({
      where: { status: { in: ['SENT', 'FAILED'] }, createdAt: { lt: cutoff } },
    });
    return r.count;
  }
}
