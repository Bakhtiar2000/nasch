import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const typeInclude = {
  attributes: {
    orderBy: { sortOrder: 'asc' },
    include: {
      attribute: { include: { options: { orderBy: { sortOrder: 'asc' } } } },
    },
  },
} satisfies Prisma.ProductTypeInclude;

@Injectable()
export class ProductTypeRepository {
  constructor(private readonly prisma: PrismaService) {}

  attributes() {
    return this.prisma.attribute.findMany({
      orderBy: { name: 'asc' },
      include: { options: { orderBy: { sortOrder: 'asc' } } },
    });
  }
  attribute(id: string) {
    return this.prisma.attribute.findUnique({
      where: { id },
      include: { options: true },
    });
  }
  attributeByKey(key: string) {
    return this.prisma.attribute.findUnique({ where: { key } });
  }
  attributesByIds(ids: string[]) {
    return this.prisma.attribute.findMany({ where: { id: { in: ids } } });
  }
  createAttribute(data: Prisma.AttributeCreateInput) {
    return this.prisma.attribute.create({ data, include: { options: true } });
  }
  updateAttribute(id: string, data: Prisma.AttributeUpdateInput) {
    return this.prisma.attribute.update({
      where: { id },
      data,
      include: { options: true },
    });
  }

  option(id: string) {
    return this.prisma.attributeOption.findUnique({ where: { id } });
  }
  optionByValue(attributeId: string, value: string) {
    return this.prisma.attributeOption.findUnique({
      where: { attributeId_value: { attributeId, value } },
    });
  }
  createOption(data: Prisma.AttributeOptionUncheckedCreateInput) {
    return this.prisma.attributeOption.create({ data });
  }
  updateOption(id: string, data: Prisma.AttributeOptionUpdateInput) {
    return this.prisma.attributeOption.update({ where: { id }, data });
  }
  async optionInUse(id: string) {
    const [v, a] = await Promise.all([
      this.prisma.variantOption.count({ where: { optionId: id } }),
      this.prisma.productAttributeValue.count({ where: { optionId: id } }),
    ]);
    return v + a > 0;
  }
  deleteOption(id: string) {
    return this.prisma.attributeOption.delete({ where: { id } });
  }

  types() {
    return this.prisma.productType.findMany({
      orderBy: { name: 'asc' },
      include: typeInclude,
    });
  }
  type(id: string) {
    return this.prisma.productType.findUnique({
      where: { id },
      include: typeInclude,
    });
  }
  typeByName(name: string) {
    return this.prisma.productType.findUnique({ where: { name } });
  }
  productsOfType(id: string) {
    return this.prisma.product.count({ where: { productTypeId: id } });
  }

  saveType(
    id: string | null,
    data: { name: string; nameBn: string | null; isActive: boolean },
    attributes: {
      attributeId: string;
      isRequired: boolean;
      isFilterable: boolean;
    }[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const row = id
        ? await tx.productType.update({ where: { id }, data })
        : await tx.productType.create({ data });
      await tx.productTypeAttribute.deleteMany({
        where: { productTypeId: row.id },
      });
      if (attributes.length)
        await tx.productTypeAttribute.createMany({
          data: attributes.map((a, i) => ({
            ...a,
            productTypeId: row.id,
            sortOrder: i,
          })),
        });
      return tx.productType.findUniqueOrThrow({
        where: { id: row.id },
        include: typeInclude,
      });
    });
  }
  deleteType(id: string) {
    return this.prisma.productType.delete({ where: { id } });
  }
}
