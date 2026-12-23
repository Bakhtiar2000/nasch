import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Prisma } from 'src/generated/prisma';
import { AuditService } from 'src/main/audit/audit.service';
import { PricingService } from 'src/main/pricing/pricing.service';
import { campaignProblem, campaignState } from './campaign-rules';
import type { CreateCampaignDto, UpdateCampaignDto } from './campaign.dto';
import { CampaignRepository, type CampaignRow } from './campaign.repository';

const FIELDS = [
  'name',
  'collectionId',
  'discountType',
  'discountValue',
  'startsAt',
  'endsAt',
  'isActive',
] as const;

/** A value as the audit log stores it and as two values compare. */
const plain = (v: unknown) =>
  v instanceof Date
    ? v.toISOString()
    : v instanceof Prisma.Decimal
      ? v.toString()
      : v;

@Injectable()
export class CampaignService {
  constructor(
    private readonly repo: CampaignRepository,
    private readonly pricing: PricingService,
    private readonly audit: AuditService,
  ) {}

  private view(
    c: CampaignRow,
    now: Date,
    sold?: { units: number; orders: number },
  ) {
    return {
      id: c.id,
      name: c.name,
      discountType: c.discountType,
      discountValue: c.discountValue.toString(),
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      isActive: c.isActive,
      state: campaignState(c, now),
      collection: {
        id: c.collectionId,
        slug: c.collection.slug,
        name: c.collection.translations[0]?.name ?? c.collection.slug,
        products: c.collection._count.products,
        // A hidden collection still prices its products; staff should know.
        visible: c.collection.isActive,
      },
      sold: sold ?? { units: 0, orders: 0 },
      updatedAt: c.updatedAt,
    };
  }

  async list() {
    const rows = await this.repo.list();
    const sales = await this.repo.sales(rows.map((r) => r.id));
    const now = new Date();
    return rows.map((r) => this.view(r, now, sales.get(r.id)));
  }

  private async check(terms: {
    collectionId: string;
    discountType: CampaignRow['discountType'];
    discountValue: number;
    startsAt: Date;
    endsAt: Date;
  }) {
    const problem = campaignProblem(terms, new Date());
    if (problem) throw new BadRequestException(problem);
    if (!(await this.repo.collectionExists(terms.collectionId)))
      throw new BadRequestException('Unknown collection');
  }

  async create(dto: CreateCampaignDto, actorId: string) {
    const terms = {
      collectionId: dto.collectionId,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      startsAt: new Date(dto.startsAt),
      endsAt: new Date(dto.endsAt),
    };
    await this.check(terms);
    const row = await this.repo.create({
      ...terms,
      name: dto.name,
      isActive: dto.isActive ?? false,
      createdBy: actorId,
    });
    await this.pricing.refresh();
    await this.audit.record({
      entityType: 'Campaign',
      entityId: row.id,
      action: AuditAction.CREATE,
      summary: `Campaign "${row.name}" created`,
      newValues: Object.fromEntries(FIELDS.map((f) => [f, plain(row[f])])),
    });
    return this.view(row, new Date());
  }

  async update(id: string, dto: UpdateCampaignDto) {
    const current = await this.repo.byId(id);
    if (!current) throw new NotFoundException('Campaign not found');
    const now = new Date();
    if (campaignState(current, now) === 'ENDED')
      throw new ConflictException(
        'An ended campaign is history and cannot change',
      );
    const next = {
      name: dto.name ?? current.name,
      collectionId: dto.collectionId ?? current.collectionId,
      discountType: dto.discountType ?? current.discountType,
      discountValue: dto.discountValue ?? current.discountValue.toNumber(),
      startsAt: dto.startsAt ? new Date(dto.startsAt) : current.startsAt,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : current.endsAt,
      isActive: dto.isActive ?? current.isActive,
    };
    await this.check(next);
    const row = await this.repo.update(id, next);
    await this.pricing.refresh();
    const diff = FIELDS.filter((f) => plain(current[f]) !== plain(row[f]));
    if (diff.length)
      await this.audit.record({
        entityType: 'Campaign',
        entityId: id,
        action: AuditAction.UPDATE,
        summary: `Campaign "${row.name}" changed: ${diff.join(', ')}`,
        oldValues: Object.fromEntries(diff.map((f) => [f, plain(current[f])])),
        newValues: Object.fromEntries(diff.map((f) => [f, plain(row[f])])),
      });
    return this.view(row, new Date());
  }

  async remove(id: string) {
    const current = await this.repo.byId(id);
    if (!current) throw new NotFoundException('Campaign not found');
    if (!(await this.repo.deleteUnused(id)))
      throw new ConflictException(
        'Orders were priced by this campaign. Switch it off instead.',
      );
    await this.pricing.refresh();
    await this.audit.record({
      entityType: 'Campaign',
      entityId: id,
      action: AuditAction.DELETE,
      summary: `Campaign "${current.name}" deleted`,
    });
    return { deleted: true };
  }
}
