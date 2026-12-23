import { Injectable } from '@nestjs/common';
import { HttpException, HttpStatus } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma, type OrderStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { claimStock, restoreStock } from 'src/main/inventory/stock-ledger';
import {
  claimCapacity,
  releaseCapacity,
  type CapacityClaim,
} from 'src/main/capacity/capacity-ledger';
import { asDbDate } from 'src/common/dhaka-time';
import type { Money } from 'src/utils/money';
import { ALLOWED_WHILE_HELD, endsHold, HOLDABLE } from './order-status';

export interface PlacementLine {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string | null;
  sku: string;
  imageUrl: string | null;
  unitPrice: Money;
  campaignId: string | null;
  quantity: number;
  lineTotal: Money;
  madeToOrder: boolean;
}

export interface Placement {
  idempotencyKey: string;
  userId: string | null;
  customer: { name: string; phone: string; email: string | null };
  addressId: string | null;
  /** Saved for a signed-in customer who typed a new address. */
  saveAddress: Prisma.AddressUncheckedCreateInput | null;
  thanaId: string;
  shippingAddress: Prisma.InputJsonValue;
  paymentMethod: 'COD' | 'SSLCOMMERZ' | 'BKASH' | 'NAGAD';
  currency: string;
  subtotal: Money;
  discountTotal: Money;
  deliveryFee: Money;
  total: Money;
  notes: string | null;
  locale: 'bn' | 'en';
  deliveryDate: string | null;
  capacity: CapacityClaim[];
  coupon: { id: string; code: string; guestKey: string | null } | null;
  lines: PlacementLine[];
  cartId: string | null;
  /** M-42: where the customer came from (normalised by AnalyticsService). */
  attribution: Prisma.InputJsonValue | undefined;
  trafficSource: string | null;
  trafficMedium: string | null;
  trafficCampaign: string | null;
  visitorKey: string | null;
}

export const orderInclude = {
  items: { orderBy: { productName: 'asc' } },
  events: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  byKey(idempotencyKey: string) {
    return this.prisma.order.findUnique({
      where: { idempotencyKey },
      include: orderInclude,
    });
  }
  byNumber(orderNumber: string) {
    return this.prisma.order.findUnique({
      where: { orderNumber },
      include: orderInclude,
    });
  }
  byId(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });
  }
  ownedAddress(id: string, userId: string) {
    return this.prisma.address.findFirst({
      where: { id, userId, archivedAt: null },
    });
  }
  forUser(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      orderBy: { placedAt: 'desc' },
      take: 50,
      include: { items: true },
    });
  }

  async list(filter: {
    status?: OrderStatus;
    held?: boolean;
    searchTerm?: string;
    skip: number;
    take: number;
  }) {
    const where: Prisma.OrderWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.held ? { heldAt: { not: null } } : {}),
      ...(filter.searchTerm
        ? {
            OR: [
              {
                orderNumber: {
                  contains: filter.searchTerm,
                  mode: 'insensitive',
                },
              },
              { customerPhone: { contains: filter.searchTerm } },
              {
                customerName: {
                  contains: filter.searchTerm,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        orderBy: { placedAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        include: { items: true },
      }),
      this.prisma.order.count({ where }),
    ]);
    return { rows, total };
  }

  /** A staff note on the timeline: append-only like every event, never shown to the customer. */
  /** Puts a hold on an order that has none and has not left; false if it moved. */
  placeHold(orderId: string, actorId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: orderId, heldAt: null, status: { in: [...HOLDABLE] } },
        data: { holdReason: reason, heldAt: new Date(), heldById: actorId },
      });
      if (count !== 1) return false;
      await tx.orderEvent.create({
        data: {
          orderId,
          type: 'HOLD_PLACED',
          actorType: 'STAFF',
          actorId,
          note: reason,
        },
      });
      return true;
    });
  }

  /** Takes the hold off; false if there was none. */
  releaseHold(orderId: string, actorId: string, note: string | null) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: orderId, heldAt: { not: null } },
        data: { holdReason: null, heldAt: null, heldById: null },
      });
      if (count !== 1) return false;
      await tx.orderEvent.create({
        data: {
          orderId,
          type: 'HOLD_RELEASED',
          actorType: 'STAFF',
          actorId,
          note,
        },
      });
      return true;
    });
  }

  addNote(orderId: string, actorId: string, note: string) {
    return this.prisma.orderEvent.create({
      data: { orderId, type: 'NOTE', actorType: 'STAFF', actorId, note },
    });
  }

  /** Orders placed in [from, to) for a spreadsheet, oldest first. */
  forExport(filter: {
    status?: OrderStatus;
    from: Date;
    to: Date;
    take: number;
  }) {
    return this.prisma.order.findMany({
      where: {
        placedAt: { gte: filter.from, lt: filter.to },
        ...(filter.status ? { status: filter.status } : {}),
      },
      orderBy: { placedAt: 'asc' },
      take: filter.take,
      select: {
        orderNumber: true,
        placedAt: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        customerName: true,
        customerPhone: true,
        customerEmail: true,
        subtotal: true,
        discountTotal: true,
        deliveryFee: true,
        total: true,
        currency: true,
        couponCode: true,
        deliveryDate: true,
        items: { select: { sku: true, quantity: true } },
        shippingAddress: true,
      },
    });
  }

  /** Thana and district names for addresses that store only ids. */
  thanaNames(ids: string[]) {
    return this.prisma.thana.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, district: { select: { name: true } } },
    });
  }

  /**
   * Place an order: one transaction that claims every unit of stock, claims the
   * coupon, writes the order, its lines, the ledger and the first timeline
   * entry, and empties the basket. Anything that fails rolls all of it back.
   */
  place(p: Placement) {
    return this.prisma.$transaction(async (tx) => {
      const [{ n }] = await tx.$queryRaw<
        { n: bigint }[]
      >`SELECT nextval('order_number_seq') AS n`;
      const orderId = randomUUID();
      const orderNumber = `NSC-${n.toString()}`;

      let addressId = p.addressId;
      if (p.saveAddress) {
        const saved = await tx.address.create({ data: p.saveAddress });
        addressId = saved.id;
      }

      await tx.order.create({
        data: {
          id: orderId,
          orderNumber,
          userId: p.userId,
          customerName: p.customer.name,
          customerPhone: p.customer.phone,
          customerEmail: p.customer.email,
          paymentMethod: p.paymentMethod,
          currency: p.currency,
          subtotal: p.subtotal,
          discountTotal: p.discountTotal,
          deliveryFee: p.deliveryFee,
          total: p.total,
          couponCode: p.coupon?.code ?? null,
          addressId,
          thanaId: p.thanaId,
          shippingAddress: p.shippingAddress,
          notes: p.notes,
          locale: p.locale,
          deliveryDate: p.deliveryDate ? asDbDate(p.deliveryDate) : null,
          idempotencyKey: p.idempotencyKey,
          attribution: p.attribution,
          trafficSource: p.trafficSource,
          trafficMedium: p.trafficMedium,
          trafficCampaign: p.trafficCampaign,
          visitorKey: p.visitorKey,
          items: {
            create: p.lines.map((l) => ({
              variantId: l.variantId,
              productId: l.productId,
              productName: l.productName,
              variantName: l.variantName,
              sku: l.sku,
              imageUrl: l.imageUrl,
              unitPrice: l.unitPrice,
              campaignId: l.campaignId,
              quantity: l.quantity,
              lineTotal: l.lineTotal,
            })),
          },
          events: {
            create: {
              type: 'ORDER_PLACED',
              toStatus: 'PENDING',
              actorType: p.userId ? 'CUSTOMER' : 'GUEST',
              actorId: p.userId,
            },
          },
        },
      });

      // Stable order, so two baskets sharing items lock them the same way round.
      const stocked = p.lines
        .filter((l) => !l.madeToOrder)
        .sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const l of stocked)
        await claimStock(tx, l.variantId, l.quantity, orderId, l.productName);

      if (p.deliveryDate && p.capacity.length)
        await claimCapacity(tx, orderId, p.deliveryDate, p.capacity);

      if (p.coupon) {
        const who = p.userId ?? p.coupon.guestKey ?? 'anonymous';
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${p.coupon.id + ':' + who}))`;
        const claimed = await tx.$executeRaw`
          UPDATE "coupons" SET "usedCount" = "usedCount" + 1, "updatedAt" = now()
          WHERE "id" = ${p.coupon.id}
            AND "isActive"
            AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
        if (claimed !== 1)
          throw new HttpException(
            'This coupon has been fully used',
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        const cp = await tx.coupon.findUniqueOrThrow({
          where: { id: p.coupon.id },
          select: { perCustomerLimit: true },
        });
        if (cp.perCustomerLimit !== null) {
          const uses = await tx.couponRedemption.count({
            where: {
              couponId: p.coupon.id,
              ...(p.userId
                ? { userId: p.userId }
                : { guestKey: p.coupon.guestKey }),
            },
          });
          if (uses >= cp.perCustomerLimit)
            throw new HttpException(
              'You have already used this coupon',
              HttpStatus.UNPROCESSABLE_ENTITY,
            );
        }
        await tx.couponRedemption.create({
          data: {
            couponId: p.coupon.id,
            orderId,
            userId: p.userId,
            guestKey: p.userId ? null : p.coupon.guestKey,
          },
        });
      }

      if (p.cartId)
        await tx.cartItem.deleteMany({ where: { cartId: p.cartId } });

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: orderInclude,
      });
    });
  }

  /**
   * Compare-and-set the status. `false` means someone else changed it first.
   * Cancelled and rejected orders give their stock back in the same transaction.
   */
  changeStatus(
    id: string,
    from: OrderStatus,
    to: OrderStatus,
    actor: { type: 'CUSTOMER' | 'STAFF'; id: string },
    restock: boolean,
    note: string | null,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Compare-and-set on the hold too: a hold placed after the caller read
      // the order still stops a move a held order may not make (D-57).
      const { count } = await tx.order.updateMany({
        where: {
          id,
          status: from,
          ...(ALLOWED_WHILE_HELD.includes(to) ? {} : { heldAt: null }),
        },
        data: {
          status: to,
          ...(endsHold(to)
            ? { holdReason: null, heldAt: null, heldById: null }
            : {}),
        },
      });
      if (count !== 1) return false;
      await tx.orderEvent.create({
        data: {
          orderId: id,
          type: `STATUS_${to}`,
          fromStatus: from,
          toStatus: to,
          actorType: actor.type,
          actorId: actor.id,
          note,
        },
      });
      if (restock) {
        const items = await tx.orderItem.findMany({ where: { orderId: id } });
        for (const i of items.sort((a, b) =>
          a.variantId.localeCompare(b.variantId),
        ))
          await restoreStock(tx, i.variantId, i.quantity, id, actor.id);
        await releaseCapacity(tx, id);
        // A cancelled order frees its coupon use.
        const used = await tx.couponRedemption.findUnique({
          where: { orderId: id },
        });
        if (used) {
          await tx.couponRedemption.delete({ where: { id: used.id } });
          await tx.$executeRaw`UPDATE "coupons" SET "usedCount" = GREATEST("usedCount" - 1, 0) WHERE "id" = ${used.couponId}`;
        }
      }
      return true;
    });
  }

  /**
   * Cash collected on delivery: UNPAID → PAID by compare-and-set, with the
   * payment row and the timeline entry in the same transaction. `false` means
   * it was already paid (or changed) by someone else.
   */
  recordCash(
    order: { id: string; total: Prisma.Decimal; currency: string },
    reference: string,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: order.id, paymentMethod: 'COD', paymentStatus: 'UNPAID' },
        data: { paymentStatus: 'PAID' },
      });
      if (count !== 1) return false;
      await tx.payment.create({
        data: {
          orderId: order.id,
          method: 'COD',
          status: 'PAID',
          amount: order.total,
          currency: order.currency,
          reference,
          recordedBy: actorId,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          type: 'PAYMENT_RECEIVED',
          actorType: 'STAFF',
          actorId,
          note: reference,
        },
      });
      return true;
    });
  }
}
