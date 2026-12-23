import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from 'src/generated/prisma';
import { dhakaDate, isIsoDate } from 'src/common/dhaka-time';
import { AuditService } from 'src/main/audit/audit.service';
import { money } from 'src/utils/money';
import { lineProblem } from './purchase-rules';
import {
  PurchaseListQueryDto,
  ReceivePurchaseDto,
  SupplierDto,
} from './purchasing.dto';
import { PurchasingRepository } from './purchasing.repository';

const nullable = (v: string | undefined) => (v && v.length ? v : null);

@Injectable()
export class PurchasingService {
  constructor(
    private readonly repo: PurchasingRepository,
    private readonly audit: AuditService,
  ) {}

  suppliers(activeOnly = false) {
    return this.repo.suppliers(activeOnly);
  }

  createSupplier(dto: SupplierDto) {
    return this.repo.createSupplier({
      name: dto.name,
      phone: nullable(dto.phone),
      email: nullable(dto.email),
      address: nullable(dto.address),
      notes: nullable(dto.notes),
      isActive: dto.isActive ?? true,
    });
  }

  async updateSupplier(id: string, dto: SupplierDto) {
    if (!(await this.repo.supplier(id)))
      throw new HttpException('Supplier not found', HttpStatus.NOT_FOUND);
    return this.repo.updateSupplier(id, {
      name: dto.name,
      phone: nullable(dto.phone),
      email: nullable(dto.email),
      address: nullable(dto.address),
      notes: nullable(dto.notes),
      ...(dto.isActive === undefined ? {} : { isActive: dto.isActive }),
    });
  }

  async list(q: PurchaseListQueryDto) {
    const take = q.pageSize ?? 20;
    const page = q.pageNumber ?? 1;
    const { rows, total } = await this.repo.list({
      supplierId: q.supplierId,
      skip: (page - 1) * take,
      take,
    });
    return {
      rows,
      meta: {
        pageNumber: page,
        pageSize: take,
        totalPages: Math.ceil(total / take),
        totalCount: total,
      },
    };
  }

  async get(id: string) {
    const p = await this.repo.byId(id);
    if (!p) throw new HttpException('Purchase not found', HttpStatus.NOT_FOUND);
    return {
      ...p,
      items: p.items.map(({ variant, ...i }) => ({
        ...i,
        sku: variant.sku,
        name:
          variant.product.translations.find((t) => t.locale === 'en')?.name ??
          variant.product.slug,
      })),
    };
  }

  async receive(dto: ReceivePurchaseDto, actorId: string) {
    const supplier = await this.repo.supplier(dto.supplierId);
    if (!supplier || !supplier.isActive)
      throw new HttpException(
        'Choose an active supplier',
        HttpStatus.BAD_REQUEST,
      );
    for (const l of dto.items)
      for (const d of [l.expiresOn, l.manufacturedOn])
        if (d !== undefined && !isIsoDate(d))
          throw new HttpException('Invalid date', HttpStatus.BAD_REQUEST);
    const variants = new Map(
      (
        await this.repo.variants([
          ...new Set(dto.items.map((l) => l.variantId)),
        ])
      ).map((v) => [v.id, v]),
    );
    const today = dhakaDate(new Date());
    for (const l of dto.items) {
      const v = variants.get(l.variantId);
      const problem = lineProblem(
        l,
        v && {
          sku: v.sku,
          stockQuantity: v.stockQuantity,
          trackBatches: v.product.trackBatches,
        },
        today,
      );
      if (problem) throw new HttpException(problem, HttpStatus.BAD_REQUEST);
    }
    const done = await this.repo.receive({
      supplierId: supplier.id,
      invoiceNumber: nullable(dto.invoiceNumber),
      notes: nullable(dto.notes),
      createdBy: actorId,
      lines: dto.items.map((l) => ({
        variantId: l.variantId,
        quantity: l.quantity,
        unitCost: money(l.unitCost),
        batchNumber: nullable(l.batchNumber),
        manufacturedOn: l.manufacturedOn ?? null,
        expiresOn: l.expiresOn ?? null,
        trackBatches: variants.get(l.variantId)!.product.trackBatches,
      })),
    });
    await this.audit.record({
      entityType: 'Purchase',
      entityId: done.id,
      action: AuditAction.CREATE,
      summary: `Received ${done.reference} from ${supplier.name} (${dto.items.length} lines)`,
    });
    for (const c of done.costChanges)
      await this.audit.record({
        entityType: 'ProductVariant',
        entityId: c.variantId,
        action: AuditAction.UPDATE,
        summary: `Cost price moved to the running average after ${done.reference}`,
        oldValues: { costPrice: c.from },
        newValues: { costPrice: c.to },
      });
    return this.get(done.id);
  }
}
