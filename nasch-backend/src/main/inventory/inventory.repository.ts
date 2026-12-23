import { Injectable } from '@nestjs/common';
import type { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { shrinkLots } from './lot-ledger';

@Injectable()
export class InventoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Stocked variants, scarcest first. `low` and `q` are filtered in SQL, so nothing is cut off before it is searched. */
  list(args: { low: boolean; q?: string; take: number }) {
    const stock: Prisma.IntNullableFilter<'ProductVariant'> = { not: null };
    if (args.low)
      stock.lte = this.prisma.productVariant.fields.lowStockThreshold;
    const q = args.q?.trim();
    return this.prisma.productVariant.findMany({
      where: {
        stockQuantity: stock,
        product: { status: { not: 'ARCHIVED' } },
        ...(q
          ? {
              OR: [
                { sku: { contains: q, mode: 'insensitive' } },
                { product: { slug: { contains: q, mode: 'insensitive' } } },
                {
                  product: {
                    translations: {
                      some: { name: { contains: q, mode: 'insensitive' } },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        sku: true,
        stockQuantity: true,
        lowStockThreshold: true,
        product: {
          select: {
            slug: true,
            translations: { select: { locale: true, name: true } },
          },
        },
      },
      orderBy: [{ stockQuantity: 'asc' }, { sku: 'asc' }],
      take: args.take,
    });
  }

  movements(variantId: string) {
    return this.prisma.stockMovement.findMany({
      where: { variantId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  /**
   * Compare-and-set a stock count and write its ADJUSTMENT movement in the
   * same transaction. Returns 'missing' / 'untracked' / 'stale' when it did
   * not apply.
   */
  adjust(args: {
    variantId: string;
    expected: number;
    next: number;
    delta: number;
    reason: string;
    actorId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.productVariant.updateMany({
        where: { id: args.variantId, stockQuantity: args.expected },
        data: { stockQuantity: args.next },
      });
      if (count !== 1) {
        const exists = await tx.productVariant.findUnique({
          where: { id: args.variantId },
          select: { stockQuantity: true },
        });
        if (!exists) return 'missing' as const;
        if (exists.stockQuantity === null) return 'untracked' as const;
        return 'stale' as const;
      }
      if (args.delta < 0) await shrinkLots(tx, args.variantId, args.next);
      await tx.stockMovement.create({
        data: {
          variantId: args.variantId,
          type: 'ADJUSTMENT',
          quantity: args.delta,
          balanceAfter: args.next,
          reason: args.reason,
          actorId: args.actorId,
        },
      });
      return 'done' as const;
    });
  }

  /** Lots still holding stock, soonest expiry first. `before` keeps those expiring on or before it. */
  batches(filter: { variantId?: string; before?: Date }) {
    return this.prisma.inventoryBatch.findMany({
      where: {
        remaining: { gt: 0 },
        ...(filter.variantId ? { variantId: filter.variantId } : {}),
        ...(filter.before ? { expiresOn: { lte: filter.before } } : {}),
      },
      orderBy: [
        { expiresOn: { sort: 'asc', nulls: 'last' } },
        { createdAt: 'asc' },
      ],
      take: 500,
      include: {
        variant: {
          select: {
            sku: true,
            stockQuantity: true,
            product: {
              select: {
                slug: true,
                translations: { select: { locale: true, name: true } },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Units of a lot thrown away (expired or damaged): out of the lot and out of
   * stock together, with an EXPIRY/DAMAGE movement. 'short' when the lot or
   * the stock no longer holds that many.
   */
  writeOff(args: {
    batchId: string;
    quantity: number;
    type: 'EXPIRY' | 'DAMAGE';
    reason: string;
    actorId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const lot = await tx.inventoryBatch.findUnique({
        where: { id: args.batchId },
        select: { variantId: true, batchNumber: true },
      });
      if (!lot) return { outcome: 'missing' as const };
      const stock = await tx.productVariant.updateMany({
        where: { id: lot.variantId, stockQuantity: { gte: args.quantity } },
        data: { stockQuantity: { decrement: args.quantity } },
      });
      const fromLot = await tx.inventoryBatch.updateMany({
        where: { id: args.batchId, remaining: { gte: args.quantity } },
        data: { remaining: { decrement: args.quantity } },
      });
      if (stock.count !== 1 || fromLot.count !== 1) throw new ShortLot();
      const after = await tx.productVariant.findUniqueOrThrow({
        where: { id: lot.variantId },
        select: { stockQuantity: true },
      });
      await tx.stockMovement.create({
        data: {
          variantId: lot.variantId,
          type: args.type,
          quantity: -args.quantity,
          balanceAfter: after.stockQuantity ?? 0,
          reason: `${lot.batchNumber ? `Lot ${lot.batchNumber}: ` : ''}${args.reason}`,
          actorId: args.actorId,
        },
      });
      return {
        outcome: 'done' as const,
        variantId: lot.variantId,
        stock: after.stockQuantity ?? 0,
      };
    });
  }
}

/** Thrown inside the write-off transaction so it rolls back. */
export class ShortLot extends Error {}
