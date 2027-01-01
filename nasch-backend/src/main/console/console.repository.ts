import { Injectable } from '@nestjs/common';
import {
  LeadStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductStatus,
  QuestionStatus,
  ReturnStatus,
  ReviewStatus,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

/** Counts behind the console summary (D-109); each is one indexed count. */
@Injectable()
export class ConsoleRepository {
  constructor(private readonly prisma: PrismaService) {}

  ordersToConfirm() {
    return this.prisma.order.count({
      where: { status: OrderStatus.PENDING, heldAt: null },
    });
  }

  ordersHeld() {
    return this.prisma.order.count({ where: { heldAt: { not: null } } });
  }

  cashToCollect() {
    return this.prisma.order.count({
      where: {
        status: OrderStatus.DELIVERED,
        paymentMethod: PaymentMethod.COD,
        paymentStatus: PaymentStatus.UNPAID,
      },
    });
  }

  returnsRequested() {
    return this.prisma.returnRequest.count({
      where: { status: ReturnStatus.REQUESTED },
    });
  }

  /** Stocked variants at or under their own threshold, as the Inventory page's "low" filter. */
  lowStock() {
    return this.prisma.productVariant.count({
      where: {
        stockQuantity: {
          not: null,
          lte: this.prisma.productVariant.fields.lowStockThreshold,
        },
        product: { status: { not: ProductStatus.ARCHIVED } },
      },
    });
  }

  /** Lots still holding stock that expire on or before `before` (or already have). */
  expiringLots(before: Date) {
    return this.prisma.inventoryBatch.count({
      where: { remaining: { gt: 0 }, expiresOn: { lte: before } },
    });
  }

  reviewsPending() {
    return this.prisma.review.count({
      where: { status: ReviewStatus.PENDING },
    });
  }

  questionsPending() {
    return this.prisma.productQuestion.count({
      where: { status: QuestionStatus.PENDING },
    });
  }

  leadsNew() {
    return this.prisma.lead.count({ where: { status: LeadStatus.NEW } });
  }
}
