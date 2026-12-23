import { Injectable } from '@nestjs/common';
import {
  AccountStatus,
  LeadActivityType,
  LeadStatus,
  Prisma,
  UserRole,
  type LeadTopic,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { OPEN } from './lead-status';

/** The order is already linked to another lead. */
export class OrderAlreadyLinked extends Error {}

const listInclude = {
  assignedTo: { select: { id: true, fullName: true } },
} satisfies Prisma.LeadInclude;

@Injectable()
export class LeadRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** An open lead from this phone about this topic, opened since `since`. */
  openDuplicate(phone: string, topic: LeadTopic, since: Date) {
    return this.prisma.lead.findFirst({
      where: {
        phone,
        topic,
        status: { in: [...OPEN] },
        createdAt: { gte: since },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, number: true },
    });
  }

  create(data: Prisma.LeadUncheckedCreateInput, actorId: string | null) {
    return this.prisma.$transaction(async (tx) => {
      const lead = await tx.lead.create({ data });
      await tx.leadActivity.create({
        data: { leadId: lead.id, type: LeadActivityType.CREATED, actorId },
      });
      return lead;
    });
  }

  addActivity(data: Prisma.LeadActivityUncheckedCreateInput) {
    return this.prisma.leadActivity.create({ data });
  }

  async list(where: Prisma.LeadWhereInput, skip: number, take: number) {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
        include: listInclude,
      }),
      this.prisma.lead.count({ where }),
    ]);
    return { rows, total };
  }

  byId(id: string) {
    return this.prisma.lead.findUnique({
      where: { id },
      include: {
        ...listInclude,
        order: {
          select: { id: true, orderNumber: true, status: true, total: true },
        },
        activities: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  /** Compare-and-set on the status it was read with; the history row goes in the same transaction. */
  moveStatus(args: {
    id: string;
    from: LeadStatus;
    to: LeadStatus;
    lostReason: string | null;
    note: string | null;
    actorId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.lead.updateMany({
        where: { id: args.id, status: args.from },
        data: {
          status: args.to,
          lostReason: args.to === LeadStatus.LOST ? args.lostReason : null,
          // A closed lead has nothing to follow up.
          ...(args.to === LeadStatus.LOST ? { nextFollowUpAt: null } : {}),
        },
      });
      if (r.count !== 1) return false;
      await tx.leadActivity.create({
        data: {
          leadId: args.id,
          type: LeadActivityType.STATUS,
          fromStatus: args.from,
          toStatus: args.to,
          note: args.to === LeadStatus.LOST ? args.lostReason : args.note,
          actorId: args.actorId,
        },
      });
      return true;
    });
  }

  assign(id: string, userId: string | null, note: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.lead.update({ where: { id }, data: { assignedToId: userId } });
      await tx.leadActivity.create({
        data: {
          leadId: id,
          type: LeadActivityType.ASSIGNED,
          note,
          actorId,
        },
      });
    });
  }

  note(args: {
    id: string;
    type: 'NOTE' | 'CALL';
    note: string;
    followUp: Date | null | undefined;
    actorId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await tx.leadActivity.create({
        data: {
          leadId: args.id,
          type: args.type,
          note: args.note,
          actorId: args.actorId,
        },
      });
      if (args.followUp !== undefined) {
        await tx.lead.update({
          where: { id: args.id },
          data: { nextFollowUpAt: args.followUp },
        });
        await tx.leadActivity.create({
          data: {
            leadId: args.id,
            type: LeadActivityType.FOLLOW_UP,
            note: args.followUp ? args.followUp.toISOString() : null,
            actorId: args.actorId,
          },
        });
      }
    });
  }

  async names(ids: string[]): Promise<{ id: string; fullName: string }[]> {
    if (!ids.length) return [];
    return this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, fullName: true },
    });
  }

  activeStaff() {
    return this.prisma.user.findMany({
      where: {
        role: { in: [UserRole.OWNER, UserRole.STAFF] },
        status: AccountStatus.ACTIVE,
      },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        role: true,
        teamRole: { select: { permissions: true } },
      },
    });
  }

  staffMember(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        role: true,
        status: true,
        teamRole: { select: { permissions: true } },
      },
    });
  }

  orderByNumber(orderNumber: string) {
    return this.prisma.order.findUnique({
      where: { orderNumber },
      select: { id: true, orderNumber: true, status: true },
    });
  }

  /** Link the order and close the lead, if it is still in the state it was read in. */
  convert(args: {
    id: string;
    from: LeadStatus;
    orderId: string;
    orderNumber: string;
    actorId: string;
  }) {
    return this.prisma
      .$transaction(async (tx) => {
        const r = await tx.lead.updateMany({
          where: { id: args.id, status: args.from, orderId: null },
          data: {
            status: LeadStatus.CONVERTED,
            orderId: args.orderId,
            nextFollowUpAt: null,
          },
        });
        if (r.count !== 1) return false;
        await tx.leadActivity.create({
          data: {
            leadId: args.id,
            type: LeadActivityType.CONVERTED,
            fromStatus: args.from,
            toStatus: LeadStatus.CONVERTED,
            note: args.orderNumber,
            actorId: args.actorId,
          },
        });
        return true;
      })
      .catch((e: unknown) => {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        )
          throw new OrderAlreadyLinked();
        throw e;
      });
  }

  async summary(userId: string, now: Date) {
    const open = { status: { in: [...OPEN] } };
    const [fresh, overdue, mine] = await this.prisma.$transaction([
      this.prisma.lead.count({ where: { status: LeadStatus.NEW } }),
      this.prisma.lead.count({
        where: { ...open, nextFollowUpAt: { lt: now } },
      }),
      this.prisma.lead.count({ where: { ...open, assignedToId: userId } }),
    ]);
    return { new: fresh, overdue, mine };
  }
}
