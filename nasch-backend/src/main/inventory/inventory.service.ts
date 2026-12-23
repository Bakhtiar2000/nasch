import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from 'src/generated/prisma';
import { AuditService } from 'src/main/audit/audit.service';
import { addDays, asDbDate, dhakaDate } from 'src/common/dhaka-time';
import {
  AdjustStockDto,
  BatchListQueryDto,
  InventoryListQueryDto,
  WriteOffDto,
} from './inventory.dto';
import { daysLeft, isExpired } from './lot-rules';
import { InventoryRepository, ShortLot } from './inventory.repository';

@Injectable()
export class InventoryService {
  constructor(
    private readonly repo: InventoryRepository,
    private readonly audit: AuditService,
  ) {}

  /** Stocked variants, scarcest first; `low` keeps only those at or under their alert level, `q` searches SKU and name. */
  async list(query: InventoryListQueryDto) {
    const rows = await this.repo.list({
      low: query.low === 'true',
      q: query.q,
      take: 300,
    });
    return rows.map((r) => ({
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
  }

  movements(variantId: string) {
    return this.repo.movements(variantId);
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
    const outcome = await this.repo.adjust({
      variantId,
      expected: dto.expected,
      next,
      delta: dto.delta,
      reason: dto.reason,
      actorId,
    });
    if (outcome === 'missing')
      throw new HttpException('Variant not found', HttpStatus.NOT_FOUND);
    if (outcome === 'untracked')
      throw new HttpException(
        'This item is made to order and has no stock count',
        HttpStatus.BAD_REQUEST,
      );
    if (outcome === 'stale')
      throw new HttpException(
        'Stock changed while you were editing. Reload and try again.',
        HttpStatus.CONFLICT,
      );
    await this.audit.record({
      entityType: 'Stock',
      entityId: variantId,
      action: AuditAction.UPDATE,
      summary: `Stock adjusted ${dto.delta > 0 ? '+' : ''}${dto.delta} (${dto.expected} → ${next}): ${dto.reason}`,
      oldValues: { stock: dto.expected },
      newValues: { stock: next },
    });
    return { variantId, stock: next };
  }

  async batches(q: BatchListQueryDto) {
    const today = dhakaDate(new Date());
    const rows = await this.repo.batches({
      variantId: q.variantId,
      before:
        q.expiringWithinDays === undefined
          ? undefined
          : asDbDate(addDays(today, q.expiringWithinDays)),
    });
    return rows.map((b) => {
      const expiresOn = b.expiresOn?.toISOString().slice(0, 10) ?? null;
      return {
        id: b.id,
        variantId: b.variantId,
        sku: b.variant.sku,
        name:
          b.variant.product.translations.find((t) => t.locale === 'en')?.name ??
          b.variant.product.slug,
        batchNumber: b.batchNumber,
        manufacturedOn: b.manufacturedOn?.toISOString().slice(0, 10) ?? null,
        expiresOn,
        daysLeft: expiresOn ? daysLeft(expiresOn, today) : null,
        expired: expiresOn ? isExpired({ expiresOn }, today) : false,
        received: b.received,
        remaining: b.remaining,
        createdAt: b.createdAt,
      };
    });
  }

  async writeOff(batchId: string, dto: WriteOffDto, actorId: string) {
    const result = await this.repo
      .writeOff({ batchId, ...dto, actorId })
      .catch((e: unknown) => {
        if (e instanceof ShortLot)
          throw new HttpException(
            'That lot (or the stock) no longer holds that many. Reload and try again.',
            HttpStatus.CONFLICT,
          );
        throw e;
      });
    if (result.outcome === 'missing')
      throw new HttpException('Lot not found', HttpStatus.NOT_FOUND);
    await this.audit.record({
      entityType: 'Stock',
      entityId: result.variantId,
      action: AuditAction.UPDATE,
      summary: `Wrote off ${dto.quantity} (${dto.type.toLowerCase()}) from lot ${batchId.slice(0, 8)}: ${dto.reason}`,
      newValues: { stock: result.stock },
    });
    return { variantId: result.variantId, stock: result.stock };
  }
}
