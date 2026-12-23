import { Injectable } from '@nestjs/common';
import {
  Prisma,
  ProductStatus,
  type Locale,
  type OrderStatus,
  type ReviewStatus,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

export class ReviewExists extends Error {}

@Injectable()
export class ReviewRepository {
  constructor(private readonly prisma: PrismaService) {}

  publicProduct(slug: string) {
    return this.prisma.product.findFirst({
      where: { slug, status: ProductStatus.ACTIVE },
      select: { id: true, ratingAverage: true, ratingCount: true },
    });
  }

  /** The latest order in which this customer received this product. */
  receivedOrder(
    userId: string,
    productId: string,
    statuses: readonly OrderStatus[],
  ) {
    return this.prisma.order.findFirst({
      where: {
        userId,
        status: { in: [...statuses] },
        items: { some: { productId } },
      },
      orderBy: { placedAt: 'desc' },
      select: { id: true },
    });
  }

  async create(data: {
    productId: string;
    userId: string;
    orderId: string | null;
    rating: number;
    title: string | null;
    body: string;
    locale: Locale;
  }) {
    try {
      return await this.prisma.review.create({ data });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ReviewExists();
      throw e;
    }
  }

  mine(userId: string, productId: string) {
    return this.prisma.review.findUnique({
      where: { userId_productId: { userId, productId } },
    });
  }

  async approved(productId: string, skip: number, take: number) {
    const where = { productId, status: 'APPROVED' as const };
    const [rows, total, groups] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          rating: true,
          title: true,
          body: true,
          orderId: true,
          locale: true,
          createdAt: true,
          user: { select: { fullName: true } },
        },
      }),
      this.prisma.review.count({ where }),
      this.prisma.review.groupBy({
        by: ['rating'],
        where,
        _count: { _all: true },
        orderBy: { rating: 'asc' },
      }),
    ]);
    return {
      rows,
      total,
      groups: groups.map((g) => ({
        rating: g.rating,
        count: (g._count as { _all: number })._all,
      })),
    };
  }

  async forConsole(
    status: ReviewStatus | undefined,
    skip: number,
    take: number,
  ) {
    const where: Prisma.ReviewWhereInput = status ? { status } : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          user: { select: { fullName: true } },
          product: {
            select: {
              slug: true,
              translations: { select: { locale: true, name: true } },
            },
          },
        },
      }),
      this.prisma.review.count({ where }),
    ]);
    return { rows, total };
  }

  byId(id: string) {
    return this.prisma.review.findUnique({ where: { id } });
  }

  /**
   * Move a review by compare-and-set and recompute its product's rating from
   * approved reviews, in one transaction. False when it moved meanwhile.
   */
  moderate(args: {
    id: string;
    productId: string;
    from: ReviewStatus;
    to: ReviewStatus;
    actorId: string;
    note: string | null;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.review.updateMany({
        where: { id: args.id, status: args.from },
        data: {
          status: args.to,
          moderatedBy: args.actorId,
          moderatedAt: new Date(),
          decisionNote: args.note,
        },
      });
      if (count !== 1) return false;
      const agg = await tx.review.aggregate({
        where: { productId: args.productId, status: 'APPROVED' },
        _avg: { rating: true },
        _count: { _all: true },
      });
      await tx.product.update({
        where: { id: args.productId },
        data: {
          ratingCount: agg._count._all,
          ratingAverage:
            agg._avg.rating === null
              ? null
              : new Prisma.Decimal(agg._avg.rating).toDecimalPlaces(2),
        },
      });
      return true;
    });
  }
}
