import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction, type StockTakeStatus } from 'src/generated/prisma';
import { AuditService } from 'src/main/audit/audit.service';
import { OpenStockTakeDto, RecordCountsDto } from './stock-take.dto';
import { CountsMoved, StockTakeRepository } from './stock-take.repository';

const notOpen = () =>
  new HttpException('This stock take is no longer open', HttpStatus.CONFLICT);

@Injectable()
export class StockTakeService {
  constructor(
    private readonly repo: StockTakeRepository,
    private readonly audit: AuditService,
  ) {}

  list(status?: StockTakeStatus) {
    return this.repo.list(status);
  }

  async get(id: string) {
    const t = await this.repo.byId(id);
    if (!t)
      throw new HttpException('Stock take not found', HttpStatus.NOT_FOUND);
    return {
      ...t,
      lines: t.lines.map(({ variant, ...l }) => ({
        ...l,
        sku: variant.sku,
        name:
          variant.product.translations.find((x) => x.locale === 'en')?.name ??
          variant.product.slug,
        // The live figure, so the screen can show what moved since counting.
        current: variant.stockQuantity ?? 0,
        difference: l.counted === null ? null : l.counted - l.expected,
      })),
    };
  }

  async open(dto: OpenStockTakeDto, actorId: string) {
    const variants = await this.repo.countable(dto.variantIds);
    if (variants.length === 0)
      throw new HttpException(
        'Nothing to count: no stocked items match',
        HttpStatus.BAD_REQUEST,
      );
    const t = await this.repo.open({
      note: dto.note?.length ? dto.note : null,
      createdBy: actorId,
      lines: variants.map((v) => ({
        variantId: v.id,
        expected: v.stockQuantity ?? 0,
      })),
    });
    return this.get(t.id);
  }

  async recordCounts(id: string, dto: RecordCountsDto) {
    const t = await this.repo.byId(id);
    if (!t)
      throw new HttpException('Stock take not found', HttpStatus.NOT_FOUND);
    const onTake = new Set(t.lines.map((l) => l.variantId));
    const stray = dto.lines.find((l) => !onTake.has(l.variantId));
    if (stray)
      throw new HttpException(
        'An item is not on this stock take',
        HttpStatus.BAD_REQUEST,
      );
    if (!(await this.repo.recordCounts(id, dto.lines))) throw notOpen();
    return this.get(id);
  }

  async commit(id: string, actorId: string) {
    const result = await this.repo.commit(id, actorId).catch((e: unknown) => {
      if (e instanceof CountsMoved)
        throw new HttpException(
          `Stock moved since these were counted: ${e.skus.join(', ')}. Count them again, then commit. Nothing was changed.`,
          HttpStatus.CONFLICT,
        );
      throw e;
    });
    if (!result) throw notOpen();
    await this.audit.record({
      entityType: 'StockTake',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Stock take committed: ${result.applied} lines counted, ${result.changed} corrected`,
      oldValues: { status: 'OPEN' },
      newValues: { status: 'COMMITTED' },
    });
    return this.get(id);
  }

  async cancel(id: string) {
    const { count } = await this.repo.cancel(id);
    if (count !== 1) throw notOpen();
    return this.get(id);
  }
}
