import { Injectable } from '@nestjs/common';
import {
  Prisma,
  ProductStatus,
  type QuestionStatus,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const PRODUCT_NAME = {
  select: {
    id: true,
    slug: true,
    translations: { select: { locale: true, name: true } },
  },
} as const;

@Injectable()
export class QuestionRepository {
  constructor(private readonly prisma: PrismaService) {}

  publicProduct(slug: string) {
    return this.prisma.product.findFirst({
      where: { slug, status: ProductStatus.ACTIVE },
      select: { id: true },
    });
  }

  productExists(id: string) {
    return this.prisma.product.count({ where: { id } });
  }

  answered(productId: string, take: number) {
    return this.prisma.productQuestion.findMany({
      where: { productId, status: 'ANSWERED' },
      orderBy: { answeredAt: 'desc' },
      take,
      select: {
        id: true,
        userId: true,
        question: true,
        answer: true,
        answeredAt: true,
        user: { select: { fullName: true } },
      },
    });
  }

  openCount(userId: string) {
    return this.prisma.productQuestion.count({
      where: { userId, status: 'PENDING' },
    });
  }

  ask(productId: string, userId: string, question: string) {
    return this.prisma.productQuestion.create({
      data: { productId, userId, question },
      select: { id: true, question: true, status: true, createdAt: true },
    });
  }

  /** The asker's own questions on a product that are still waiting. */
  mineWaiting(productId: string, userId: string) {
    return this.prisma.productQuestion.findMany({
      where: { productId, userId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, question: true, status: true, createdAt: true },
    });
  }

  createFaq(data: {
    productId: string;
    createdBy: string;
    question: string;
    answer: string;
  }) {
    return this.prisma.productQuestion.create({
      data: {
        ...data,
        status: 'ANSWERED',
        answeredBy: data.createdBy,
        answeredAt: new Date(),
      },
      select: { id: true, status: true },
    });
  }

  async forConsole(
    where: { status?: QuestionStatus; productId?: string },
    skip: number,
    take: number,
  ) {
    const filter: Prisma.ProductQuestionWhereInput = {
      ...(where.status ? { status: where.status } : {}),
      ...(where.productId ? { productId: where.productId } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.productQuestion.findMany({
        where: filter,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          user: { select: { fullName: true } },
          product: PRODUCT_NAME,
        },
      }),
      this.prisma.productQuestion.count({ where: filter }),
    ]);
    return { rows, total };
  }

  byId(id: string) {
    return this.prisma.productQuestion.findUnique({
      where: { id },
      include: {
        user: {
          select: { fullName: true, phone: true, email: true, locale: true },
        },
        product: PRODUCT_NAME,
      },
    });
  }

  /** Compare-and-set on status and last change. False when it moved meanwhile. */
  async move(args: {
    id: string;
    from: QuestionStatus;
    seen: Date;
    data: Prisma.ProductQuestionUpdateManyMutationInput;
  }) {
    const { count } = await this.prisma.productQuestion.updateMany({
      where: { id: args.id, status: args.from, updatedAt: args.seen },
      data: args.data,
    });
    return count === 1;
  }
}
