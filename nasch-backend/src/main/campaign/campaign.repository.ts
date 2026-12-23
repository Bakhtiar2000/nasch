import { Injectable } from '@nestjs/common';
import { Locale, OrderStatus, Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const SELECT = {
  id: true,
  name: true,
  collectionId: true,
  discountType: true,
  discountValue: true,
  startsAt: true,
  endsAt: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  collection: {
    select: {
      slug: true,
      isActive: true,
      translations: { where: { locale: Locale.en }, select: { name: true } },
      _count: { select: { products: true } },
    },
  },
} satisfies Prisma.CampaignSelect;

export type CampaignRow = Prisma.CampaignGetPayload<{ select: typeof SELECT }>;

@Injectable()
export class CampaignRepository {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.campaign.findMany({
      orderBy: [{ endsAt: 'desc' }, { id: 'asc' }],
      select: SELECT,
    });
  }

  byId(id: string) {
    return this.prisma.campaign.findUnique({ where: { id }, select: SELECT });
  }

  collectionExists(id: string) {
    return this.prisma.collection.count({ where: { id } }).then((n) => n === 1);
  }

  create(data: Prisma.CampaignUncheckedCreateInput) {
    return this.prisma.campaign.create({ data, select: SELECT });
  }

  update(id: string, data: Prisma.CampaignUncheckedUpdateInput) {
    return this.prisma.campaign.update({ where: { id }, data, select: SELECT });
  }

  /** False when an order line used it: history keeps its campaign. */
  async deleteUnused(id: string) {
    const used = await this.prisma.orderItem.count({
      where: { campaignId: id },
    });
    if (used) return false;
    await this.prisma.campaign.delete({ where: { id } });
    return true;
  }

  /** Units and orders priced by each campaign (orders not cancelled/refused). */
  async sales(ids: string[]) {
    if (!ids.length)
      return new Map<string, { units: number; orders: number }>();
    const rows = await this.prisma.$queryRaw<
      { campaignId: string; units: bigint; orders: bigint }[]
    >`
      SELECT i."campaignId", sum(i."quantity") AS units, count(DISTINCT i."orderId") AS orders
      FROM "order_items" i JOIN "orders" o ON o."id" = i."orderId"
      WHERE i."campaignId" IN (${Prisma.join(ids)})
        AND o."status" NOT IN (${OrderStatus.CANCELLED}::"OrderStatus", ${OrderStatus.REJECTED}::"OrderStatus")
      GROUP BY i."campaignId"`;
    return new Map(
      rows.map((r) => [
        r.campaignId,
        { units: Number(r.units), orders: Number(r.orders) },
      ]),
    );
  }
}
