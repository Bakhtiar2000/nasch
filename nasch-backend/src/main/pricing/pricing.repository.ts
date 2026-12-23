import { Injectable } from '@nestjs/common';
import { Prisma, ProductStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class PricingRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Switched-on campaigns not yet over, with the products they cover. */
  liveCampaigns(now: Date) {
    return this.prisma.campaign.findMany({
      where: { isActive: true, endsAt: { gt: now } },
      select: {
        id: true,
        collectionId: true,
        discountType: true,
        discountValue: true,
        startsAt: true,
        endsAt: true,
        collection: { select: { products: { select: { productId: true } } } },
      },
    });
  }

  // ---- listing price sort key (D-60) -----------------------------------

  /** Active variant list prices and the stored sort price, for these products. */
  sortPriceInputs(productIds: string[]) {
    return this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        sortPrice: true,
        variants: {
          where: { status: ProductStatus.ACTIVE },
          select: { price: true },
        },
      },
    });
  }

  /**
   * One statement, by raw SQL so `updatedAt` stays the time a person last
   * changed the product (a campaign starting is not an edit).
   */
  setSortPrices(changes: { id: string; price: Prisma.Decimal }[]) {
    const ids = changes.map((c) => c.id);
    const prices = changes.map((c) => c.price.toFixed(2));
    return this.prisma.$executeRaw`
      UPDATE "products" p SET "sortPrice" = c.price
      FROM (
        SELECT unnest(${ids}::text[]) AS id,
               unnest(${prices}::numeric[]) AS price
      ) c
      WHERE p."id" = c.id`;
  }

  /**
   * Every product no campaign covers sorts by its list price: puts back the
   * ones a campaign that has ended had lowered. One statement; untouched rows
   * are not written.
   */
  resetSortPrices(exceptIds: string[]) {
    return this.prisma.$executeRaw`
      UPDATE "products" SET "sortPrice" = "minPrice"
      WHERE "sortPrice" IS DISTINCT FROM "minPrice"
        AND NOT ("id" = ANY(${exceptIds}::text[]))`;
  }
}
