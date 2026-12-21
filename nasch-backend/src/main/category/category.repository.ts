import { Injectable } from '@nestjs/common';
import { Locale, Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const withTranslations = {
  translations: true,
} satisfies Prisma.CategoryInclude;

export interface TranslationInput {
  locale: Locale;
  name: string;
  description?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
}

@Injectable()
export class CategoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(onlyActive: boolean) {
    return this.prisma.category.findMany({
      where: onlyActive ? { isActive: true } : undefined,
      include: withTranslations,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** Every node, cheaply: enough to check cycles and depth. */
  findShape() {
    return this.prisma.category.findMany({
      select: { id: true, parentId: true },
    });
  }

  findBySlug(slug: string) {
    return this.prisma.category.findUnique({
      where: { slug },
      include: withTranslations,
    });
  }

  findById(id: string) {
    return this.prisma.category.findUnique({
      where: { id },
      include: withTranslations,
    });
  }

  async slugTaken(slug: string, exceptId?: string) {
    const row = await this.prisma.category.findUnique({
      where: { slug },
      select: { id: true },
    });
    return !!row && row.id !== exceptId;
  }

  create(
    data: {
      slug: string;
      parentId: string | null;
      imageUrl: string | null;
      sortOrder: number;
      isActive: boolean;
    },
    translations: TranslationInput[],
  ) {
    return this.prisma.category.create({
      data: { ...data, translations: { create: translations } },
      include: withTranslations,
    });
  }

  update(
    id: string,
    data: Prisma.CategoryUncheckedUpdateInput,
    translations: TranslationInput[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.categoryTranslation.deleteMany({
        where: {
          categoryId: id,
          locale: { notIn: translations.map((t) => t.locale) },
        },
      });
      for (const t of translations) {
        await tx.categoryTranslation.upsert({
          where: { categoryId_locale: { categoryId: id, locale: t.locale } },
          create: { categoryId: id, ...t },
          update: t,
        });
      }
      return tx.category.update({
        where: { id },
        data,
        include: withTranslations,
      });
    });
  }

  counts(id: string) {
    return Promise.all([
      this.prisma.category.count({ where: { parentId: id } }),
      this.prisma.product.count({ where: { categoryId: id } }),
    ]).then(([children, products]) => ({ children, products }));
  }

  productCounts() {
    return this.prisma.product.groupBy({
      by: ['categoryId'],
      where: { status: 'ACTIVE' },
      _count: { _all: true },
    });
  }

  delete(id: string) {
    return this.prisma.category.delete({ where: { id } });
  }
}
