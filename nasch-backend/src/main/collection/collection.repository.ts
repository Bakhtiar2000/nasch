import { Injectable } from '@nestjs/common';
import { Prisma, ProductStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const include = {
  translations: true,
  products: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.CollectionInclude;

@Injectable()
export class CollectionRepository {
  constructor(private readonly prisma: PrismaService) {}

  all() {
    return this.prisma.collection.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include,
    });
  }
  byId(id: string) {
    return this.prisma.collection.findUnique({ where: { id }, include });
  }
  bySlug(slug: string) {
    return this.prisma.collection.findUnique({ where: { slug }, include });
  }
  slugTaken(slug: string, exceptId?: string) {
    return this.prisma.collection
      .findUnique({ where: { slug }, select: { id: true } })
      .then((r) => !!r && r.id !== exceptId);
  }
  existingProducts(ids: string[]) {
    return this.prisma.product.count({ where: { id: { in: ids } } });
  }
  activeCounts(collectionIds: string[]) {
    return this.prisma.collectionProduct.groupBy({
      by: ['collectionId'],
      where: {
        collectionId: { in: collectionIds },
        product: { status: ProductStatus.ACTIVE },
      },
      _count: { _all: true },
    });
  }

  save(
    id: string | null,
    data: Omit<Prisma.CollectionUncheckedCreateInput, 'id'>,
    translations: {
      locale: 'bn' | 'en';
      name: string;
      description: string | null;
    }[],
    productIds: string[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const row = id
        ? await tx.collection.update({ where: { id }, data })
        : await tx.collection.create({ data });
      await tx.collectionTranslation.deleteMany({
        where: {
          collectionId: row.id,
          locale: { notIn: translations.map((t) => t.locale) },
        },
      });
      for (const t of translations)
        await tx.collectionTranslation.upsert({
          where: {
            collectionId_locale: { collectionId: row.id, locale: t.locale },
          },
          create: { ...t, collectionId: row.id },
          update: t,
        });
      await tx.collectionProduct.deleteMany({
        where: { collectionId: row.id },
      });
      if (productIds.length)
        await tx.collectionProduct.createMany({
          data: productIds.map((productId, i) => ({
            collectionId: row.id,
            productId,
            sortOrder: i,
          })),
        });
      return tx.collection.findUniqueOrThrow({
        where: { id: row.id },
        include,
      });
    });
  }
  delete(id: string) {
    return this.prisma.collection.delete({ where: { id } });
  }

  /** Campaigns price through a collection, so it cannot go while they exist. */
  campaignCount(id: string) {
    return this.prisma.campaign.count({ where: { collectionId: id } });
  }
}
