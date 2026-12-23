import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { asDbDate } from 'src/common/dhaka-time';
import { averageCost } from './purchase-rules';

export interface ReceiveLine {
  variantId: string;
  quantity: number;
  unitCost: Prisma.Decimal;
  batchNumber: string | null;
  manufacturedOn: string | null;
  expiresOn: string | null;
  trackBatches: boolean;
}

@Injectable()
export class PurchasingRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---- suppliers ----------------------------------------------------------

  suppliers(activeOnly: boolean) {
    return this.prisma.supplier.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      take: 500,
    });
  }
  supplier(id: string) {
    return this.prisma.supplier.findUnique({ where: { id } });
  }
  createSupplier(data: Prisma.SupplierCreateInput) {
    return this.prisma.supplier.create({ data });
  }
  updateSupplier(id: string, data: Prisma.SupplierUpdateInput) {
    return this.prisma.supplier.update({ where: { id }, data });
  }

  // ---- purchases ----------------------------------------------------------

  /** What a purchase line needs to know about its variant. */
  variants(ids: string[]) {
    return this.prisma.productVariant.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        sku: true,
        stockQuantity: true,
        product: { select: { trackBatches: true } },
      },
    });
  }

  async list(filter: { supplierId?: string; skip: number; take: number }) {
    const where: Prisma.PurchaseRecordWhereInput = filter.supplierId
      ? { supplierId: filter.supplierId }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.purchaseRecord.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        include: {
          supplier: { select: { id: true, name: true } },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.purchaseRecord.count({ where }),
    ]);
    return { rows, total };
  }

  byId(id: string) {
    return this.prisma.purchaseRecord.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, name: true } },
        items: {
          include: {
            batch: true,
            variant: {
              select: {
                sku: true,
                product: {
                  select: {
                    slug: true,
                    translations: { select: { locale: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Receive a delivery: one transaction that writes the record and its lines,
   * adds the units to stock with a PURCHASE movement each, opens a lot for
   * tracked products and moves each variant's cost to the running average.
   * Returns the cost changes for the audit log.
   */
  receive(args: {
    supplierId: string;
    invoiceNumber: string | null;
    notes: string | null;
    createdBy: string;
    lines: ReceiveLine[];
  }) {
    return this.prisma.$transaction(async (tx) => {
      const [{ n }] = await tx.$queryRaw<
        { n: bigint }[]
      >`SELECT nextval('purchase_number_seq') AS n`;
      const reference = `PUR-${n.toString()}`;
      const totalCost = args.lines.reduce(
        (sum, l) => sum.plus(l.unitCost.times(l.quantity)),
        new Prisma.Decimal(0),
      );
      const record = await tx.purchaseRecord.create({
        data: {
          reference,
          supplierId: args.supplierId,
          invoiceNumber: args.invoiceNumber,
          notes: args.notes,
          totalCost,
          createdBy: args.createdBy,
        },
      });

      const costChanges: {
        variantId: string;
        from: string | null;
        to: string;
      }[] = [];
      // Stable order, so two deliveries of the same items lock them alike.
      const lines = [...args.lines].sort((a, b) =>
        a.variantId.localeCompare(b.variantId),
      );
      for (const l of lines) {
        const before = await tx.productVariant.findUniqueOrThrow({
          where: { id: l.variantId },
          select: { costPrice: true },
        });
        const after = await tx.productVariant.update({
          where: { id: l.variantId },
          data: { stockQuantity: { increment: l.quantity } },
          select: { stockQuantity: true },
        });
        const stockAfter = after.stockQuantity ?? 0;
        const cost = averageCost({
          oldCost: before.costPrice,
          stockBefore: stockAfter - l.quantity,
          quantity: l.quantity,
          unitCost: l.unitCost,
        });
        if (!before.costPrice || !before.costPrice.equals(cost)) {
          await tx.productVariant.update({
            where: { id: l.variantId },
            data: { costPrice: cost },
          });
          costChanges.push({
            variantId: l.variantId,
            from: before.costPrice?.toString() ?? null,
            to: cost.toString(),
          });
        }
        const item = await tx.purchaseItem.create({
          data: {
            purchaseId: record.id,
            variantId: l.variantId,
            quantity: l.quantity,
            unitCost: l.unitCost,
            lineCost: l.unitCost.times(l.quantity),
          },
        });
        if (l.trackBatches)
          await tx.inventoryBatch.create({
            data: {
              variantId: l.variantId,
              batchNumber: l.batchNumber,
              manufacturedOn: l.manufacturedOn
                ? asDbDate(l.manufacturedOn)
                : null,
              expiresOn: l.expiresOn ? asDbDate(l.expiresOn) : null,
              received: l.quantity,
              remaining: l.quantity,
              purchaseItemId: item.id,
            },
          });
        await tx.stockMovement.create({
          data: {
            variantId: l.variantId,
            type: 'PURCHASE',
            quantity: l.quantity,
            balanceAfter: stockAfter,
            reason: reference,
            actorId: args.createdBy,
          },
        });
      }
      return { id: record.id, reference, costChanges };
    });
  }
}
