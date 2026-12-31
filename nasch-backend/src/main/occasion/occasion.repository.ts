import { Injectable } from '@nestjs/common';
import { AccountStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const OWN = {
  id: true,
  label: true,
  month: true,
  day: true,
  daysBefore: true,
  lastSentYear: true,
  createdAt: true,
} as const;

@Injectable()
export class OccasionRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.occasionReminder.findMany({
      where: { userId },
      orderBy: [{ month: 'asc' }, { day: 'asc' }, { createdAt: 'asc' }],
      select: OWN,
    });
  }

  /** Counted and written in one transaction, so a double submit cannot pass the cap. */
  create(
    userId: string,
    data: { label: string; month: number; day: number; daysBefore: number },
    max: number,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
      const count = await tx.occasionReminder.count({ where: { userId } });
      if (count >= max) return null;
      return tx.occasionReminder.create({
        data: { ...data, userId, consentedAt: new Date() },
        select: OWN,
      });
    });
  }

  remove(userId: string, id: string) {
    return this.prisma.occasionReminder.deleteMany({ where: { id, userId } });
  }

  /** Reminders whose occasion falls in one of `months`, for an active, real account. */
  inMonths(months: number[]) {
    return this.prisma.occasionReminder.findMany({
      where: {
        month: { in: months },
        user: { status: AccountStatus.ACTIVE, isGuest: false },
      },
      select: {
        id: true,
        label: true,
        month: true,
        day: true,
        daysBefore: true,
        lastSentYear: true,
        user: {
          select: { fullName: true, phone: true, email: true, locale: true },
        },
      },
    });
  }

  /** Compare-and-set: true only for the one caller that recorded `year`. */
  async markSent(id: string, year: number) {
    const r = await this.prisma.occasionReminder.updateMany({
      where: {
        id,
        OR: [{ lastSentYear: null }, { lastSentYear: { lt: year } }],
      },
      data: { lastSentYear: year },
    });
    return r.count === 1;
  }
}
