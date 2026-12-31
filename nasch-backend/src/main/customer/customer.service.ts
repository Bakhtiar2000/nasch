import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from 'src/generated/prisma';
import { AuditService, type AuditOrigin } from 'src/main/audit/audit.service';
import { ConsentService } from 'src/main/consent/consent.service';
import { SettingService } from 'src/main/setting/setting.service';
import { toCsv } from 'src/utils/csv';
import type { CustomerQueryDto, CreateTagDto } from './customer.dto';
import {
  CustomerRepository,
  type CustomerFilter,
  type CustomerRow,
} from './customer.repository';
import {
  SEGMENTS,
  segmentCutoffs,
  tagName,
  type SegmentKey,
} from './segment-rules';

const PAGE = 25;
const EXPORT_LIMIT = 10_000;

const notFound = (what: string) =>
  new HttpException(`${what} not found`, HttpStatus.NOT_FOUND);

@Injectable()
export class CustomerService {
  constructor(
    private readonly repo: CustomerRepository,
    private readonly settings: SettingService,
    private readonly consent: ConsentService,
    private readonly audit: AuditService,
  ) {}

  private async cutoffs() {
    const n = (k: Parameters<SettingService['get']>[0]) =>
      this.settings.get<number>(k);
    const [nw, hv, fm, fw, ar, ia, ab] = await Promise.all([
      n('segments.newWithinDays'),
      n('segments.highValueMinSpend'),
      n('segments.frequentMinOrders'),
      n('segments.frequentWithinDays'),
      n('segments.atRiskAfterDays'),
      n('segments.inactiveAfterDays'),
      n('cartReminder.firstAfterHours'),
    ]);
    return segmentCutoffs(
      {
        newWithinDays: nw,
        highValueMinSpend: hv,
        frequentMinOrders: fm,
        frequentWithinDays: fw,
        atRiskAfterDays: ar,
        inactiveAfterDays: ia,
        abandonedAfterHours: ab,
      },
      new Date(),
    );
  }

  private shape(r: CustomerRow) {
    const flags: Record<SegmentKey, boolean> = {
      new: r.seg_new,
      returning: r.seg_returning,
      frequent: r.seg_frequent,
      high_value: r.seg_high_value,
      at_risk: r.seg_at_risk,
      inactive: r.seg_inactive,
      abandoned_cart: r.seg_abandoned_cart,
      failed_delivery: r.seg_failed_delivery,
    };
    return {
      id: r.id,
      fullName: r.fullName,
      email: r.email,
      phone: r.phone,
      status: r.status,
      joinedAt: r.createdAt,
      orders: Number(r.orders),
      lastOrderAt: r.lastOrderAt,
      spent: r.spent.toFixed(2),
      segments: SEGMENTS.filter((s) => flags[s]),
    };
  }

  private filter(q: CustomerQueryDto): CustomerFilter {
    return { q: q.q || undefined, segment: q.segment, tagId: q.tagId };
  }

  async list(q: CustomerQueryDto) {
    const page = q.pageNumber ?? 1;
    const c = await this.cutoffs();
    const [rows, counts] = await Promise.all([
      this.repo.list(
        c,
        this.filter(q),
        q.sort ?? 'joined',
        (page - 1) * PAGE,
        PAGE,
      ),
      this.repo.counts(c),
    ]);
    const tags = await this.tagMap(rows.map((r) => r.id));
    const total = Number(rows[0]?.total ?? 0);
    return {
      rows: rows.map((r) => ({ ...this.shape(r), tags: tags.get(r.id) ?? [] })),
      counts,
      meta: {
        pageNumber: page,
        pageSize: PAGE,
        totalPages: Math.max(1, Math.ceil(total / PAGE)),
        totalCount: total,
      },
    };
  }

  private async tagMap(ids: string[]) {
    const map = new Map<string, { id: string; name: string }[]>();
    if (!ids.length) return map;
    for (const a of await this.repo.tagsOf(ids)) {
      const list = map.get(a.userId) ?? [];
      list.push(a.tag);
      map.set(a.userId, list);
    }
    return map;
  }

  async detail(id: string) {
    const profile = await this.repo.profile(id);
    if (!profile) throw notFound('Customer');
    const [row, orders, tags, marketing] = await Promise.all([
      this.cutoffs().then((c) => this.repo.one(c, id)),
      this.repo.recentOrders(id, 10),
      this.tagMap([id]),
      this.consent.preferences(id),
    ]);
    if (!row) throw notFound('Customer');
    const { _count, ...p } = profile;
    return {
      ...p,
      ...this.shape(row),
      addresses: _count.addresses,
      reviews: _count.reviews,
      wishlist: _count.wishlist,
      tags: tags.get(id) ?? [],
      marketing,
      recentOrders: orders.map((o) => ({ ...o, total: o.total.toFixed(2) })),
    };
  }

  async exportCsv(q: CustomerQueryDto, origin: AuditOrigin) {
    const rows = await this.repo.all(
      await this.cutoffs(),
      this.filter(q),
      EXPORT_LIMIT,
    );
    const tags = await this.tagMap(rows.map((r) => r.id));
    // Personal data leaving the console is always on the record (SECURITY.md §6).
    await this.audit.record(
      {
        action: AuditAction.READ,
        entityType: 'Customer',
        summary: `Exported ${rows.length} customers to CSV`,
        newValues: { filters: { ...q } },
      },
      { origin },
    );
    return toCsv(
      [
        'name',
        'email',
        'phone',
        'joined',
        'orders',
        'last_order',
        'spent_bdt',
        'segments',
        'tags',
      ],
      rows.map((r) => {
        const s = this.shape(r);
        return [
          s.fullName,
          s.email,
          s.phone,
          s.joinedAt,
          s.orders,
          s.lastOrderAt,
          s.spent,
          s.segments.join(' '),
          (tags.get(r.id) ?? []).map((t) => t.name).join('; '),
        ];
      }),
    );
  }

  // ---- tags --------------------------------------------------------------

  async tags() {
    return (await this.repo.tags()).map((t) => ({
      id: t.id,
      name: t.name,
      customers: t._count.assignments,
    }));
  }

  async createTag(dto: CreateTagDto, actorId: string) {
    const n = tagName(dto.name);
    if (!n)
      throw new HttpException(
        'A tag needs a name of 1–40 characters',
        HttpStatus.BAD_REQUEST,
      );
    const tag = await this.repo.createTag(n.name, n.key, actorId);
    if (!tag)
      throw new HttpException('That tag already exists', HttpStatus.CONFLICT);
    return tag;
  }

  async deleteTag(id: string) {
    if (!(await this.repo.deleteTag(id))) throw notFound('Tag');
    return { deleted: true };
  }

  private async both(userId: string, tagId: string) {
    const [isCustomer, tag] = await Promise.all([
      this.repo.isCustomer(userId),
      this.repo.tag(tagId),
    ]);
    if (!isCustomer) throw notFound('Customer');
    if (!tag) throw notFound('Tag');
  }

  async tag(userId: string, tagId: string, actorId: string) {
    await this.both(userId, tagId);
    await this.repo.assign(userId, tagId, actorId);
    return (await this.tagMap([userId])).get(userId) ?? [];
  }

  async untag(userId: string, tagId: string) {
    await this.both(userId, tagId);
    await this.repo.unassign(userId, tagId);
    return (await this.tagMap([userId])).get(userId) ?? [];
  }
}
