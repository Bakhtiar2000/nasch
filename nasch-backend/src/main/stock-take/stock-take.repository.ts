import { Injectable } from '@nestjs/common';
import type { StockTakeStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { shrinkLots } from 'src/main/inventory/lot-ledger';

/** Thrown inside the commit so nothing applies; carries the SKUs that moved. */
export class CountsMoved extends Error {
  constructor(readonly skus: string[]) {
    super('Stock moved since it was counted');
  }
}

const lineInclude = {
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
} as const;

@Injectable()
export class StockTakeRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(status?: StockTakeStatus) {
    return this.prisma.stockTake.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { _count: { select: { lines: true } } },
    });
  }

  byId(id: string) {
    return this.prisma.stockTake.findUnique({
      where: { id },
      include: {
        lines: { include: lineInclude, orderBy: { variant: { sku: 'asc' } } },
      },
    });
  }

  /** Stocked, not-archived variants to count. */
  countable(variantIds?: string[]) {
    return this.prisma.productVariant.findMany({
      where: {
        stockQuantity: { not: null },
        product: { status: { not: 'ARCHIVED' } },
        ...(variantIds ? { id: { in: variantIds } } : {}),
      },
      select: { id: true, stockQuantity: true },
      orderBy: { sku: 'asc' },
      take: 5000,
    });
  }

  open(args: {
    note: string | null;
    createdBy: string;
    lines: { variantId: string; expected: number }[];
  }) {
    return this.prisma.stockTake.create({
      data: {
        note: args.note,
        createdBy: args.createdBy,
        lines: { create: args.lines },
      },
    });
  }

  /**
   * Record counts on an open take. Each counted line also re-reads the system
   * figure, so the commit can tell whether stock moved after the count.
   * Returns false when the take is no longer open.
   */
  recordCounts(id: string, lines: { variantId: string; counted: number }[]) {
    return this.prisma.$transaction(async (tx) => {
      const take = await tx.stockTake.findUnique({
        where: { id },
        select: { status: true },
      });
      if (take?.status !== 'OPEN') return false;
      const now = new Date();
      const stock = new Map(
        (
          await tx.productVariant.findMany({
            where: { id: { in: lines.map((l) => l.variantId) } },
            select: { id: true, stockQuantity: true },
          })
        ).map((v) => [v.id, v.stockQuantity ?? 0]),
      );
      for (const l of lines)
        await tx.stockTakeLine.updateMany({
          where: { stockTakeId: id, variantId: l.variantId },
          data: {
            counted: l.counted,
            countedAt: now,
            expected: stock.get(l.variantId) ?? 0,
          },
        });
      return true;
    });
  }

  /**
   * Apply every counted line or none. A line applies by compare-and-set on
   * the figure it was counted against; if any variant moved since, the whole
   * commit rolls back with the SKUs that moved. Uncounted lines are left out.
   */
  commit(id: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.stockTake.updateMany({
        where: { id, status: 'OPEN' },
        data: {
          status: 'COMMITTED',
          committedBy: actorId,
          committedAt: new Date(),
        },
      });
      if (count !== 1) return null;
      const lines = await tx.stockTakeLine.findMany({
        where: { stockTakeId: id, counted: { not: null } },
        include: { variant: { select: { sku: true } } },
        orderBy: { variantId: 'asc' },
      });
      const moved: string[] = [];
      let changed = 0;
      for (const l of lines) {
        const counted = l.counted!;
        const cas = await tx.productVariant.updateMany({
          where: { id: l.variantId, stockQuantity: l.expected },
          data: { stockQuantity: counted },
        });
        if (cas.count !== 1) {
          moved.push(l.variant.sku);
          continue;
        }
        if (counted === l.expected) continue;
        changed += 1;
        if (counted < l.expected) await shrinkLots(tx, l.variantId, counted);
        await tx.stockMovement.create({
          data: {
            variantId: l.variantId,
            type: 'STOCK_TAKE',
            quantity: counted - l.expected,
            balanceAfter: counted,
            reason: `Stock take ${id.slice(0, 8)}`,
            actorId,
          },
        });
      }
      if (moved.length) throw new CountsMoved(moved);
      return { applied: lines.length, changed };
    });
  }

  cancel(id: string) {
    return this.prisma.stockTake.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'CANCELLED' },
    });
  }
}
