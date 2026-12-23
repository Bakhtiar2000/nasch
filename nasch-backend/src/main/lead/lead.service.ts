import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import {
  AccountStatus,
  AuditAction,
  LeadActivityType,
  LeadSource,
  LeadStatus,
  Prisma,
  UserRole,
  type Locale,
} from 'src/generated/prisma';
import { AnalyticsService } from 'src/main/analytics/analytics.service';
import { AuditService } from 'src/main/audit/audit.service';
import { permissionsOf } from 'src/main/team/access';
import { money } from 'src/utils/money';
import {
  CONVERTIBLE_ORDER,
  LEAD_FLOW,
  OPEN,
  canMove,
  isOverdue,
  leadRef,
  parseLeadRef,
} from './lead-status';
import {
  AssignLeadDto,
  ConvertLeadDto,
  CreateInquiryDto,
  CreateLeadDto,
  LeadNoteDto,
  LeadQueryDto,
  LeadStatusDto,
} from './lead.dto';
import { LeadRepository, OrderAlreadyLinked } from './lead.repository';

const PAGE = 25;
/** A second message about the same thing within a day joins the open lead. */
const DUPLICATE_WINDOW_MS = 24 * 3_600_000;

const fail = (status: HttpStatus, message: string) =>
  new HttpException(message, status);

@Injectable()
export class LeadService {
  constructor(
    private readonly repo: LeadRepository,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
  ) {}

  private fields(dto: CreateInquiryDto) {
    if (dto.eventDate) {
      const day = new Date(`${dto.eventDate}T00:00:00Z`);
      if (Number.isNaN(day.getTime()))
        throw fail(HttpStatus.BAD_REQUEST, 'Use a date like 2027-02-14');
    }
    return {
      topic: dto.topic,
      name: dto.name,
      phone: dto.phone,
      email: dto.email || null,
      company: dto.company || null,
      message: dto.message,
      eventDate: dto.eventDate ? new Date(`${dto.eventDate}T00:00:00Z`) : null,
      quantity: dto.quantity ?? null,
      budget: dto.budget ? money(dto.budget) : null,
    };
  }

  /**
   * The website form. A filled honeypot is accepted and dropped, so a bot
   * learns nothing. A repeat from the same phone about the same thing joins
   * the open lead instead of making a second one.
   */
  async inquire(dto: CreateInquiryDto, locale: Locale) {
    if (dto.website) return { received: true };
    const data = this.fields(dto);
    const dup = await this.repo.openDuplicate(
      data.phone,
      data.topic,
      new Date(Date.now() - DUPLICATE_WINDOW_MS),
    );
    if (dup) {
      await this.repo.addActivity({
        leadId: dup.id,
        type: LeadActivityType.MESSAGE,
        note: data.message,
      });
      return { received: true, reference: leadRef(dup.number) };
    }
    const lead = await this.repo.create(
      { ...data, source: LeadSource.WEBSITE, locale },
      null,
    );
    // A joined duplicate is the same lead, so only a new one counts.
    await this.analytics.record('generate_lead', { locale });
    return { received: true, reference: leadRef(lead.number) };
  }

  async createByStaff(dto: CreateLeadDto, actorId: string, locale: Locale) {
    const lead = await this.repo.create(
      {
        ...this.fields(dto),
        source: dto.source,
        locale,
        createdById: actorId,
        assignedToId: actorId,
      },
      actorId,
    );
    return this.get(lead.id);
  }

  async list(q: LeadQueryDto, userId: string) {
    const page = q.pageNumber ?? 1;
    const and: Prisma.LeadWhereInput[] = [];
    if (q.status) and.push({ status: q.status });
    else if (q.scope === 'open') and.push({ status: { in: [...OPEN] } });
    if (q.mine) and.push({ assignedToId: userId });
    if (q.overdue)
      and.push({
        status: { in: [...OPEN] },
        nextFollowUpAt: { lt: new Date() },
      });
    if (q.q) {
      const n = parseLeadRef(q.q);
      const digits = q.q.replace(/\D/g, '');
      and.push({
        OR: [
          ...(n ? [{ number: n }] : []),
          { name: { contains: q.q, mode: 'insensitive' } },
          { company: { contains: q.q, mode: 'insensitive' } },
          ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : []),
        ],
      });
    }
    const { rows, total } = await this.repo.list(
      { AND: and },
      (page - 1) * PAGE,
      PAGE,
    );
    const now = new Date();
    return {
      rows: rows.map((l) => ({
        ...l,
        reference: leadRef(l.number),
        overdue: isOverdue(l, now),
      })),
      meta: {
        pageNumber: page,
        pageSize: PAGE,
        totalPages: Math.max(1, Math.ceil(total / PAGE)),
        totalCount: total,
      },
    };
  }

  /** Who a lead can be given to: active staff who can work leads. */
  async assignees() {
    return (await this.repo.activeStaff())
      .filter((u) =>
        permissionsOf(u.role, u.teamRole?.permissions).includes('crm.manage'),
      )
      .map((u) => ({ id: u.id, fullName: u.fullName }));
  }

  summary(userId: string) {
    return this.repo.summary(userId, new Date());
  }

  async get(id: string) {
    const lead = await this.repo.byId(id);
    if (!lead) throw fail(HttpStatus.NOT_FOUND, 'Lead not found');
    const actors = new Map(
      (
        await this.repo.names([
          ...new Set(
            lead.activities.flatMap((a) => (a.actorId ? [a.actorId] : [])),
          ),
        ])
      ).map((u) => [u.id, u.fullName]),
    );
    return {
      ...lead,
      activities: lead.activities.map((a) => ({
        ...a,
        actor: a.actorId ? (actors.get(a.actorId) ?? null) : null,
      })),
      reference: leadRef(lead.number),
      overdue: isOverdue(lead, new Date()),
      nextStatuses: LEAD_FLOW[lead.status],
      canConvert: OPEN.includes(lead.status),
    };
  }

  async setStatus(id: string, dto: LeadStatusDto, actorId: string) {
    const lead = await this.repo.byId(id);
    if (!lead) throw fail(HttpStatus.NOT_FOUND, 'Lead not found');
    if (dto.status === LeadStatus.CONVERTED)
      throw fail(
        HttpStatus.BAD_REQUEST,
        'A lead is converted by linking the order it became',
      );
    if (!canMove(lead.status, dto.status))
      throw fail(
        HttpStatus.CONFLICT,
        `A ${lead.status.toLowerCase()} lead cannot become ${dto.status.toLowerCase()}`,
      );
    const done = await this.repo.moveStatus({
      id,
      from: lead.status,
      to: dto.status,
      lostReason: dto.lostReason ?? null,
      note: dto.note || null,
      actorId,
    });
    if (!done)
      throw fail(
        HttpStatus.CONFLICT,
        'The lead changed while you were looking. Reload and try again.',
      );
    await this.audit.record({
      entityType: 'Lead',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Lead ${leadRef(lead.number)} ${lead.status.toLowerCase()} → ${dto.status.toLowerCase()}`,
      oldValues: { status: lead.status },
      newValues: { status: dto.status },
    });
    return this.get(id);
  }

  async assign(id: string, dto: AssignLeadDto, actorId: string) {
    const lead = await this.repo.byId(id);
    if (!lead) throw fail(HttpStatus.NOT_FOUND, 'Lead not found');
    let note = 'Unassigned';
    if (dto.userId) {
      const u = await this.repo.staffMember(dto.userId);
      const able =
        u &&
        u.status === AccountStatus.ACTIVE &&
        (u.role === UserRole.OWNER || u.role === UserRole.STAFF) &&
        permissionsOf(u.role, u.teamRole?.permissions).includes('crm.manage');
      if (!able)
        throw fail(
          HttpStatus.BAD_REQUEST,
          'Leads can be given only to active staff who can work leads',
        );
      note = u.fullName;
    }
    await this.repo.assign(id, dto.userId, note, actorId);
    return this.get(id);
  }

  async note(id: string, dto: LeadNoteDto, actorId: string) {
    const lead = await this.repo.byId(id);
    if (!lead) throw fail(HttpStatus.NOT_FOUND, 'Lead not found');
    let followUp: Date | null | undefined;
    if (dto.nextFollowUpAt === null) followUp = null;
    else if (dto.nextFollowUpAt) {
      followUp = new Date(dto.nextFollowUpAt);
      if (!OPEN.includes(lead.status))
        throw fail(HttpStatus.CONFLICT, 'Only an open lead has a follow-up');
    }
    await this.repo.note({
      id,
      type: dto.type,
      note: dto.note,
      followUp,
      actorId,
    });
    return this.get(id);
  }

  /**
   * The lead became this order. The order must exist, must not be cancelled
   * or refused, and may close only one lead.
   */
  async convert(id: string, dto: ConvertLeadDto, actorId: string) {
    const lead = await this.repo.byId(id);
    if (!lead) throw fail(HttpStatus.NOT_FOUND, 'Lead not found');
    if (!OPEN.includes(lead.status))
      throw fail(
        HttpStatus.CONFLICT,
        `A ${lead.status.toLowerCase()} lead cannot be converted`,
      );
    const order = await this.repo.orderByNumber(dto.orderNumber.toUpperCase());
    if (!order) throw fail(HttpStatus.NOT_FOUND, 'No order with that number');
    if (!CONVERTIBLE_ORDER(order.status))
      throw fail(
        HttpStatus.CONFLICT,
        `Order ${order.orderNumber} is ${order.status.toLowerCase()}`,
      );
    let done: boolean;
    try {
      done = await this.repo.convert({
        id,
        from: lead.status,
        orderId: order.id,
        orderNumber: order.orderNumber,
        actorId,
      });
    } catch (e) {
      if (e instanceof OrderAlreadyLinked)
        throw fail(
          HttpStatus.CONFLICT,
          `Order ${order.orderNumber} already closed another lead`,
        );
      throw e;
    }
    if (!done)
      throw fail(
        HttpStatus.CONFLICT,
        'The lead changed while you were looking. Reload and try again.',
      );
    await this.audit.record({
      entityType: 'Lead',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Lead ${leadRef(lead.number)} converted to ${order.orderNumber}`,
      oldValues: { status: lead.status },
      newValues: {
        status: LeadStatus.CONVERTED,
        orderNumber: order.orderNumber,
      },
    });
    return this.get(id);
  }
}
