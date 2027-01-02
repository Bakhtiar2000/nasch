import { Injectable } from '@nestjs/common';
import { ProductStatus, type Prisma } from 'src/generated/prisma';
import { dhakaDate } from 'src/common/dhaka-time';
import { AnalyticsService } from '../analytics/analytics.service';
import {
  DELIVERED_WINDOW_MS,
  NO_FACTS,
  firstName,
  nextOccasion,
  stageOf,
  type JourneyFacts,
} from './journey-rules';
import { JourneyRepository } from './journey.repository';

/**
 * Facts Coco greets a visitor with (D-117). A signed-in account gets its own
 * orders, name and occasions; a guest gets only the order their own browser
 * placed (the visitor link of D-114), never a name. Nothing here is written.
 */
@Injectable()
export class JourneyService {
  constructor(
    private readonly repo: JourneyRepository,
    private readonly analytics: AnalyticsService,
  ) {}

  async forAccount(userId: string, now = new Date()): Promise<JourneyFacts> {
    const where: Prisma.OrderWhereInput = { userId };
    const [user, orders, active, delivered, occasions] = await Promise.all([
      this.repo.firstNameOf(userId),
      this.repo.ordersWentAhead(where),
      this.repo.activeOrder(where),
      this.repo.deliveredSince(
        where,
        new Date(now.getTime() - DELIVERED_WINDOW_MS),
      ),
      this.repo.occasions(userId),
    ]);
    let review: string | null = null;
    if (delivered) {
      const shown = delivered.items.filter(
        (i) => i.variant.product.status === ProductStatus.ACTIVE,
      );
      const reviewed = await this.repo.reviewedProducts(
        userId,
        shown.map((i) => i.productId),
      );
      review =
        shown.find((i) => !reviewed.has(i.productId))?.variant.product.slug ??
        null;
    }
    return {
      name: firstName(user?.fullName),
      orders,
      active: this.active(active),
      delivered: delivered ? { number: delivered.orderNumber, review } : null,
      occasion: nextOccasion(occasions, dhakaDate(now)),
    };
  }

  async forGuest(visitorId: string, now = new Date()): Promise<JourneyFacts> {
    const key = this.analytics.visitorKeyOf(visitorId);
    const orderId = key ? await this.repo.guestOrderId(key) : null;
    if (!orderId) return NO_FACTS;
    const where: Prisma.OrderWhereInput = { id: orderId };
    const [orders, active, delivered] = await Promise.all([
      this.repo.ordersWentAhead(where),
      this.repo.activeOrder(where),
      this.repo.deliveredSince(
        where,
        new Date(now.getTime() - DELIVERED_WINDOW_MS),
      ),
    ]);
    return {
      ...NO_FACTS,
      orders,
      active: this.active(active),
      // Reviews need an account: a guest is only asked how it was.
      delivered: delivered
        ? { number: delivered.orderNumber, review: null }
        : null,
    };
  }

  private active(
    o: {
      orderNumber: string;
      status: Parameters<typeof stageOf>[0];
      heldAt: Date | null;
    } | null,
  ): JourneyFacts['active'] {
    const stage = o ? stageOf(o.status, o.heldAt !== null) : null;
    return o && stage ? { number: o.orderNumber, stage } : null;
  }
}
