import { Injectable } from '@nestjs/common';
import {
  AccountStatus,
  ConsentChannel,
  OrderStatus,
  Prisma,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { RECOVERY_WINDOW_MS } from './cart-reminder-rules';

@Injectable()
export class AbandonedCartRepository {
  constructor(private readonly prisma: PrismaService) {}

  private where(from: Date, to: Date): Prisma.CartWhereInput {
    return {
      userId: { not: null },
      updatedAt: { gte: from, lte: to },
      items: { some: {} },
    };
  }

  /** Signed-in baskets with items, last touched inside the window. */
  carts(from: Date, to: Date, skip: number, take: number) {
    return this.prisma.cart.findMany({
      where: this.where(from, to),
      orderBy: { updatedAt: 'asc' },
      skip,
      take,
      select: {
        id: true,
        userId: true,
        updatedAt: true,
        items: { select: { quantity: true } },
        reminders: {
          where: { cartUpdatedAt: { gte: from } },
          select: {
            sequence: true,
            sentAt: true,
            cartUpdatedAt: true,
            channel: true,
          },
        },
      },
    });
  }

  count(from: Date, to: Date) {
    return this.prisma.cart.count({ where: this.where(from, to) });
  }

  users(ids: string[]) {
    return this.prisma.user.findMany({
      where: { id: { in: ids }, status: AccountStatus.ACTIVE },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        locale: true,
      },
    });
  }

  /** Someone who ordered after touching the basket has not abandoned it. */
  async orderedSince(userId: string, since: Date) {
    return (
      (await this.prisma.order.count({
        where: { userId, placedAt: { gt: since } },
      })) > 0
    );
  }

  /** The unique key is the claim: false if another sweep already sent it. */
  async claim(data: {
    cartId: string;
    userId: string;
    cartUpdatedAt: Date;
    sequence: number;
    channel: ConsentChannel;
  }) {
    const r = await this.prisma.cartReminder.createMany({
      data: [data],
      skipDuplicates: true,
    });
    if (r.count !== 1) return null;
    return this.prisma.cartReminder.findUnique({
      where: {
        cartId_cartUpdatedAt_sequence: {
          cartId: data.cartId,
          cartUpdatedAt: data.cartUpdatedAt,
          sequence: data.sequence,
        },
      },
      select: { id: true },
    });
  }

  /**
   * Baskets reminded since `since`, and how many of them were followed by an
   * order (not cancelled or refused) from the same customer within a week.
   */
  async stats(since: Date) {
    const [row] = await this.prisma.$queryRaw<
      { reminded: bigint; recovered: bigint; sent: bigint }[]
    >`
      SELECT
        count(DISTINCT (r."cartId", r."cartUpdatedAt")) AS reminded,
        count(*) AS sent,
        count(DISTINCT (r."cartId", r."cartUpdatedAt")) FILTER (WHERE EXISTS (
          SELECT 1 FROM "orders" o
          WHERE o."userId" = r."userId"
            AND o."placedAt" > r."sentAt"
            AND o."placedAt" <= r."sentAt" + ${RECOVERY_WINDOW_MS} * interval '1 millisecond'
            AND o."status" NOT IN (${OrderStatus.CANCELLED}::"OrderStatus", ${OrderStatus.REJECTED}::"OrderStatus")
        )) AS recovered
      FROM "cart_reminders" r
      WHERE r."sentAt" >= ${since}`;
    return {
      remindersSent: Number(row?.sent ?? 0),
      basketsReminded: Number(row?.reminded ?? 0),
      basketsRecovered: Number(row?.recovered ?? 0),
    };
  }
}
