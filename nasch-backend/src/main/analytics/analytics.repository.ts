import { Injectable } from '@nestjs/common';
import type { Prisma, VisitorLinkSource } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  insertVitals(rows: Prisma.WebVitalCreateManyInput[]) {
    return this.prisma.webVital.createMany({ data: rows });
  }

  /** Page-speed samples older than `before` (D-86: kept 90 days). */
  async deleteVitalsBefore(before: Date): Promise<number> {
    const r = await this.prisma.webVital.deleteMany({
      where: { createdAt: { lt: before } },
    });
    return r.count;
  }

  insert(rows: Prisma.AnalyticsEventCreateManyInput[]) {
    return this.prisma.analyticsEvent.createMany({ data: rows });
  }

  /** The latest owner of a browser wins (D-114): an account or a guest order. */
  linkVisitor(
    visitorKey: string,
    owner: { userId: string } | { orderId: string },
    via: VisitorLinkSource,
  ) {
    const data = {
      userId: 'userId' in owner ? owner.userId : null,
      orderId: 'orderId' in owner ? owner.orderId : null,
      via,
      linkedAt: new Date(),
    };
    return this.prisma.analyticsVisitor.upsert({
      where: { visitorKey },
      create: { visitorKey, ...data },
      update: data,
    });
  }

  /** When the oldest raw event happened; null when there are none. */
  async oldestEventAt(): Promise<Date | null> {
    const r = await this.prisma.analyticsEvent.aggregate({
      _min: { occurredAt: true },
    });
    return r._min.occurredAt;
  }

  /**
   * Folds one Dhaka day of raw events into `analytics_daily` and deletes them,
   * in one transaction: a day is either fully folded or untouched, so a
   * crashed or repeated run never counts an event twice or loses one. A later
   * fold of the same day (events cannot arrive late, but just in case) adds to
   * the totals instead of failing.
   */
  async foldDay(day: Date, start: Date, end: Date) {
    const [folded, deleted] = await this.prisma.$transaction([
      this.prisma.$executeRaw`
        INSERT INTO "analytics_daily"
          ("day", "name", "source", "medium", "campaign", "events", "visitors", "sessions")
        SELECT ${day}::date, e."name",
               coalesce(e."source", ''), coalesce(e."medium", ''), coalesce(e."campaign", ''),
               count(*), count(DISTINCT e."visitorKey"), count(DISTINCT e."sessionKey")
        FROM "analytics_events" e
        WHERE e."occurredAt" >= ${start} AND e."occurredAt" < ${end}
        GROUP BY e."name", coalesce(e."source", ''), coalesce(e."medium", ''), coalesce(e."campaign", '')
        ON CONFLICT ("day", "name", "source", "medium", "campaign") DO UPDATE SET
          "events" = "analytics_daily"."events" + EXCLUDED."events",
          "visitors" = least("analytics_daily"."visitors" + EXCLUDED."visitors",
                             "analytics_daily"."events" + EXCLUDED."events"),
          "sessions" = least("analytics_daily"."sessions" + EXCLUDED."sessions",
                             "analytics_daily"."events" + EXCLUDED."events")`,
      this.prisma.analyticsEvent.deleteMany({
        where: { occurredAt: { gte: start, lt: end } },
      }),
    ]);
    return { groups: folded, events: deleted.count };
  }
}
