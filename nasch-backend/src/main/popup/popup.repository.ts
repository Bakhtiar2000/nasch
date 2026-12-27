import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

export type PopupRow = Prisma.PopupGetPayload<object>;

@Injectable()
export class PopupRepository {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.popup.findMany({
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
      take: 200,
    });
  }

  byId(id: string) {
    return this.prisma.popup.findUnique({ where: { id } });
  }

  /** Switched on and inside its window; the service picks one. */
  live(now: Date) {
    return this.prisma.popup.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
      take: 20,
    });
  }

  create(data: Prisma.PopupUncheckedCreateInput) {
    return this.prisma.popup.create({ data });
  }

  update(id: string, data: Prisma.PopupUncheckedUpdateInput) {
    return this.prisma.popup.update({ where: { id }, data });
  }

  delete(id: string) {
    return this.prisma.popup.delete({ where: { id } });
  }
}
