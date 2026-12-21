import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditService } from 'src/main/audit/audit.service';
import { AdjustStockDto } from './inventory.dto';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Stocked variants, scarcest first; `low` keeps only those at or under their alert level. */
  async list(low: boolean) {
    const rows = await this.prisma.productVariant.findMany({
      where: {
        stockQuantity: { not: null },
        product: { status: { not: 'ARCHIVED' } },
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
      orderBy: { stockQuantity: 'asc' },
      take: 500,
    });
    const out = rows.map((r) => ({
      variantId: r.id,
      sku: r.sku,
      slug: r.product.slug,
      name:
        r.product.translations.find((t) => t.locale === 'en')?.name ??
        r.product.translations[0]?.name ??
        r.product.slug,
      stock: r.stockQuantity ?? 0,
      lowStockThreshold: r.lowStockThreshold,
      isLow: (r.stockQuantity ?? 0) <= r.lowStockThreshold,
    }));
    return low ? out.filter((r) => r.isLow) : out;
  }

  movements(variantId: string) {
    return this.prisma.stockMovement.findMany({
      where: { variantId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async adjust(variantId: string, dto: AdjustStockDto, actorId: string) {
    const next = dto.expected + dto.delta;
    if (next < 0)
      throw new HttpException(
        'Stock cannot go below zero',
        HttpStatus.BAD_REQUEST,
      );
    if (dto.delta === 0)
      throw new HttpException('Nothing to change', HttpStatus.BAD_REQUEST);
    const result = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.productVariant.updateMany({
        where: { id: variantId, stockQuantity: dto.expected },
        data: { stockQuantity: next },
      });
      if (count !== 1) {
        const exists = await tx.productVariant.findUnique({
          where: { id: variantId },
          select: { stockQuantity: true },
        });
        if (!exists)
          throw new HttpException('Variant not found', HttpStatus.NOT_FOUND);
        if (exists.stockQuantity === null)
          throw new HttpException(
            'This item is made to order and has no stock count',
            HttpStatus.BAD_REQUEST,
          );
        throw new HttpException(
          'Stock changed while you were editing. Reload and try again.',
          HttpStatus.CONFLICT,
        );
      }
      await tx.stockMovement.create({
        data: {
          variantId,
          type: 'ADJUSTMENT',
          quantity: dto.delta,
          balanceAfter: next,
          reason: dto.reason,
          actorId,
        },
      });
      return { variantId, stock: next };
    });
    await this.audit.record({
      entityType: 'Stock',
      entityId: variantId,
      action: AuditAction.UPDATE,
      summary: `Stock adjusted ${dto.delta > 0 ? '+' : ''}${dto.delta} (${dto.expected} → ${next}): ${dto.reason}`,
      oldValues: { stock: dto.expected },
      newValues: { stock: next },
    });
    return result;
  }
}
