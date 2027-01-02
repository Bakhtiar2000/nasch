import { Injectable } from '@nestjs/common';
import { OrderStatus, type Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { ACTIVE_STATUSES, ENDED } from './journey-rules';

const ORDER = {
  orderNumber: true,
  status: true,
  heldAt: true,
} as const;

/** Reads only: Coco never changes anything (D-117). */
@Injectable()
export class JourneyRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The guest order a browser placed, if that is what it is linked to. */
  async guestOrderId(visitorKey: string): Promise<string | null> {
    const link = await this.prisma.analyticsVisitor.findUnique({
      where: { visitorKey },
      select: { orderId: true },
    });
    return link?.orderId ?? null;
  }

  firstNameOf(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    });
  }

  ordersWentAhead(where: Prisma.OrderWhereInput) {
    return this.prisma.order.count({
      where: { ...where, status: { notIn: [...ENDED] } },
    });
  }

  /** The newest order still on its way. */
  activeOrder(where: Prisma.OrderWhereInput) {
    return this.prisma.order.findFirst({
      where: { ...where, status: { in: ACTIVE_STATUSES } },
      orderBy: { placedAt: 'desc' },
      select: ORDER,
    });
  }

  /** The newest order delivered since `since`, with its products. */
  deliveredSince(where: Prisma.OrderWhereInput, since: Date) {
    return this.prisma.order.findFirst({
      where: {
        ...where,
        status: OrderStatus.DELIVERED,
        events: {
          some: { toStatus: OrderStatus.DELIVERED, createdAt: { gte: since } },
        },
      },
      orderBy: { placedAt: 'desc' },
      select: {
        orderNumber: true,
        items: {
          select: {
            productId: true,
            variant: {
              select: { product: { select: { slug: true, status: true } } },
            },
          },
        },
      },
    });
  }

  async reviewedProducts(userId: string, productIds: string[]) {
    if (!productIds.length) return new Set<string>();
    const rows = await this.prisma.review.findMany({
      where: { userId, productId: { in: productIds } },
      select: { productId: true },
    });
    return new Set(rows.map((r) => r.productId));
  }

  occasions(userId: string) {
    return this.prisma.occasionReminder.findMany({
      where: { userId },
      select: { id: true, label: true, month: true, day: true },
    });
  }
}
