import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import {
  Prisma,
  type OrderStatus,
  type PaymentStatus,
  type RefundMethod,
  type ReturnReason,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { ZERO, sum } from 'src/utils/money';

const include = {
  items: true,
  refunds: true,
} satisfies Prisma.ReturnRequestInclude;

const gone = () =>
  new HttpException(
    'The return changed while you were looking. Reload and try again.',
    HttpStatus.CONFLICT,
  );

@Injectable()
export class ReturnsRepository {
  constructor(private readonly prisma: PrismaService) {}

  orderByNumber(orderNumber: string) {
    return this.prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });
  }
  orderById(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });
  }
  async deliveredAt(orderId: string) {
    const e = await this.prisma.orderEvent.findFirst({
      where: { orderId, toStatus: 'DELIVERED' },
      orderBy: { createdAt: 'desc' },
    });
    return e?.createdAt ?? null;
  }
  products(ids: string[]) {
    return this.prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, fulfilmentMode: true, shelfLifeDays: true },
    });
  }
  /** Units of each order line already in a return that was not rejected. */
  async returnedQuantities(orderId: string) {
    const rows = await this.prisma.returnItem.findMany({
      where: { returnRequest: { orderId, status: { not: 'REJECTED' } } },
    });
    const out = new Map<string, number>();
    for (const r of rows)
      out.set(r.orderItemId, (out.get(r.orderItemId) ?? 0) + r.quantity);
    return out;
  }
  async money(orderId: string) {
    const [paid, refunded] = await Promise.all([
      this.prisma.payment.findMany({ where: { orderId, status: 'PAID' } }),
      this.prisma.refund.findMany({ where: { orderId, status: 'COMPLETED' } }),
    ]);
    return {
      paid: paid.length ? sum(paid.map((p) => p.amount)) : ZERO,
      refunded: refunded.length ? sum(refunded.map((r) => r.amount)) : ZERO,
    };
  }

  forOrder(orderId: string) {
    return this.prisma.returnRequest.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
      include,
    });
  }
  list(status?: Prisma.ReturnRequestWhereInput['status']) {
    return this.prisma.returnRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        ...include,
        order: {
          select: { orderNumber: true, customerName: true, status: true },
        },
      },
    });
  }
  byId(id: string) {
    return this.prisma.returnRequest.findUnique({ where: { id }, include });
  }

  /** Open a return: the order moves to RETURN_REQUESTED by compare-and-set. */
  open(args: {
    orderId: string;
    fromStatus: OrderStatus;
    reason: ReturnReason;
    note: string | null;
    openedBy: string;
    staff: boolean;
    items: { orderItemId: string; quantity: number }[];
  }) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: args.orderId, status: args.fromStatus },
        data: { status: 'RETURN_REQUESTED' },
      });
      if (count !== 1) throw gone();
      const r = await tx.returnRequest.create({
        data: {
          orderId: args.orderId,
          reason: args.reason,
          note: args.note,
          openedBy: args.openedBy,
          openedByStaff: args.staff,
          // A failed delivery is accepted by definition.
          status: args.reason === 'DELIVERY_FAILED' ? 'APPROVED' : 'REQUESTED',
          items: { create: args.items },
        },
        include,
      });
      await tx.orderEvent.create({
        data: {
          orderId: args.orderId,
          type: 'RETURN_REQUESTED',
          fromStatus: args.fromStatus,
          toStatus: 'RETURN_REQUESTED',
          actorType: args.staff ? 'STAFF' : 'CUSTOMER',
          actorId: args.openedBy,
          note: args.reason,
        },
      });
      return r;
    });
  }

  approve(id: string, note: string | null, refundDelivery: boolean) {
    return this.prisma.returnRequest
      .updateMany({
        where: { id, status: 'REQUESTED' },
        data: { status: 'APPROVED', decisionNote: note, refundDelivery },
      })
      .then((r) => {
        if (r.count !== 1) throw gone();
      });
  }

  /** Rejected: the order goes back to DELIVERED. */
  reject(id: string, orderId: string, note: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.returnRequest.updateMany({
        where: { id, status: { in: ['REQUESTED', 'APPROVED'] } },
        data: { status: 'REJECTED', decisionNote: note },
      });
      const o = await tx.order.updateMany({
        where: { id: orderId, status: 'RETURN_REQUESTED' },
        data: { status: 'DELIVERED' },
      });
      if (r.count !== 1 || o.count !== 1) throw gone();
      await tx.orderEvent.create({
        data: {
          orderId,
          type: 'RETURN_REJECTED',
          fromStatus: 'RETURN_REQUESTED',
          toStatus: 'DELIVERED',
          actorType: 'STAFF',
          actorId,
          note,
        },
      });
    });
  }

  /** Goods are back. Restocked lines go back on sale with a RETURN movement. */
  receive(
    id: string,
    orderId: string,
    lines: {
      returnItemId: string;
      variantId: string;
      quantity: number;
      restock: boolean;
    }[],
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.returnRequest.updateMany({
        where: { id, status: 'APPROVED' },
        data: { status: 'RECEIVED' },
      });
      if (r.count !== 1) throw gone();
      for (const l of [...lines].sort((a, b) =>
        a.variantId.localeCompare(b.variantId),
      )) {
        if (!l.restock) continue;
        await tx.returnItem.update({
          where: { id: l.returnItemId },
          data: { restocked: true },
        });
        const v = await tx.productVariant.findUnique({
          where: { id: l.variantId },
          select: { stockQuantity: true },
        });
        if (!v || v.stockQuantity === null) continue;
        const after = await tx.productVariant.update({
          where: { id: l.variantId },
          data: { stockQuantity: { increment: l.quantity } },
          select: { stockQuantity: true },
        });
        await tx.stockMovement.create({
          data: {
            variantId: l.variantId,
            type: 'RETURN',
            quantity: l.quantity,
            balanceAfter: after.stockQuantity ?? 0,
            orderId,
            actorId,
            reason: `Return ${id.slice(0, 8)}`,
          },
        });
      }
      await tx.orderEvent.create({
        data: { orderId, type: 'RETURN_RECEIVED', actorType: 'STAFF', actorId },
      });
    });
  }

  /**
   * Close the return: record the refund (if any money is owed), move the order
   * to RETURNED (everything back) or back to DELIVERED (part of it), and set
   * the payment status from what was paid and refunded.
   */
  complete(args: {
    id: string;
    orderId: string;
    orderTo: 'RETURNED' | 'DELIVERED';
    refund: {
      amount: Prisma.Decimal;
      method: RefundMethod;
      reference: string;
    } | null;
    paymentStatus: PaymentStatus | null;
    actorId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.returnRequest.updateMany({
        where: { id: args.id, status: 'RECEIVED' },
        data: { status: 'COMPLETED' },
      });
      const o = await tx.order.updateMany({
        where: { id: args.orderId, status: 'RETURN_REQUESTED' },
        data: {
          status: args.orderTo,
          ...(args.paymentStatus ? { paymentStatus: args.paymentStatus } : {}),
        },
      });
      if (r.count !== 1 || o.count !== 1) throw gone();
      if (args.refund) {
        await tx.refund.create({
          data: {
            orderId: args.orderId,
            returnId: args.id,
            amount: args.refund.amount,
            method: args.refund.method,
            status: 'COMPLETED',
            reference: args.refund.reference,
            recordedBy: args.actorId,
            completedAt: new Date(),
          },
        });
        await tx.orderEvent.create({
          data: {
            orderId: args.orderId,
            type: 'REFUND_COMPLETED',
            actorType: 'STAFF',
            actorId: args.actorId,
            note: `${args.refund.amount.toString()} (${args.refund.method}, ${args.refund.reference})`,
          },
        });
      }
      await tx.orderEvent.create({
        data: {
          orderId: args.orderId,
          type: 'RETURN_COMPLETED',
          fromStatus: 'RETURN_REQUESTED',
          toStatus: args.orderTo,
          actorType: 'STAFF',
          actorId: args.actorId,
        },
      });
    });
  }
}
