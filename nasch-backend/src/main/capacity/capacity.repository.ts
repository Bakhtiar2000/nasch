import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { asDbDate } from 'src/common/dhaka-time';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class CapacityRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Live rules covering any of these products, types or categories. */
  rulesFor(ids: {
    productIds: string[];
    typeIds: string[];
    categoryIds: string[];
  }) {
    return this.prisma.productionCapacityRule.findMany({
      where: {
        isActive: true,
        OR: [
          { scope: 'PRODUCT', productId: { in: ids.productIds } },
          { scope: 'PRODUCT_TYPE', productTypeId: { in: ids.typeIds } },
          { scope: 'CATEGORY', categoryId: { in: ids.categoryIds } },
        ],
      },
    });
  }

  async blackouts(from: string, to: string) {
    const rows = await this.prisma.blackoutDate.findMany({
      where: { date: { gte: asDbDate(from), lte: asDbDate(to) } },
      orderBy: { date: 'asc' },
    });
    return rows;
  }

  usage(ruleIds: string[], from: string, to: string) {
    return this.prisma.productionCapacityUse.findMany({
      where: {
        ruleId: { in: ruleIds },
        date: { gte: asDbDate(from), lte: asDbDate(to) },
      },
    });
  }

  allRules() {
    return this.prisma.productionCapacityRule.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }
  createRule(data: Prisma.ProductionCapacityRuleUncheckedCreateInput) {
    return this.prisma.productionCapacityRule.create({ data });
  }
  updateRule(
    id: string,
    data: Prisma.ProductionCapacityRuleUncheckedUpdateInput,
  ) {
    return this.prisma.productionCapacityRule.update({ where: { id }, data });
  }
  ruleById(id: string) {
    return this.prisma.productionCapacityRule.findUnique({ where: { id } });
  }
  targetExists(scope: string, id: string) {
    const q =
      scope === 'PRODUCT'
        ? this.prisma.product.count({ where: { id } })
        : scope === 'PRODUCT_TYPE'
          ? this.prisma.productType.count({ where: { id } })
          : this.prisma.category.count({ where: { id } });
    return q.then((n) => n > 0);
  }
  addBlackout(date: string, reason: string) {
    return this.prisma.blackoutDate.create({
      data: { date: asDbDate(date), reason },
    });
  }
  blackoutTaken(date: string) {
    return this.prisma.blackoutDate
      .count({ where: { date: asDbDate(date) } })
      .then((n) => n > 0);
  }
  removeBlackout(id: string) {
    return this.prisma.blackoutDate.deleteMany({ where: { id } });
  }
}
