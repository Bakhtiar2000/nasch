import { Injectable } from '@nestjs/common';
import { HttpException, HttpStatus } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma, type OrderStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { claimStock, restoreStock } from 'src/main/inventory/stock-ledger';
import type { Money } from 'src/utils/money';

export interface PlacementLine {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string | null;
  sku: string;
  imageUrl: string | null;
  unitPrice: Money;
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
  coupon: { id: string; code: string; guestKey: string | null } | null;
  lines: PlacementLine[];
  cartId: string | null;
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
    searchTerm?: string;
    skip: number;
    take: number;
  }) {
    const where: Prisma.OrderWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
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
          idempotencyKey: p.idempotencyKey,
          items: {
            create: p.lines.map((l) => ({
              variantId: l.variantId,
              productId: l.productId,
              productName: l.productName,
              variantName: l.variantName,
              sku: l.sku,
              imageUrl: l.imageUrl,
              unitPrice: l.unitPrice,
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
      const { count } = await tx.order.updateMany({
        where: { id, status: from },
        data: { status: to },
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
