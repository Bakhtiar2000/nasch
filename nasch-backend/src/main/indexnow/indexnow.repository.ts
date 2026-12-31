import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import type { ChangedPages } from './indexnow';

/**
 * Public addresses whose page changed since a moment. Only what was ever
 * public: a draft that never went out has an address nobody should learn
 * from a search engine. Something taken down still counts, so engines
 * recrawl it and drop it.
 */
@Injectable()
export class IndexNowRepository {
  constructor(private readonly prisma: PrismaService) {}

  async changedSince(since: Date, now: Date): Promise<ChangedPages> {
    const [products, collections, pages] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where: { publishedAt: { not: null }, updatedAt: { gte: since } },
        select: { slug: true },
        take: 5_000,
      }),
      this.prisma.collection.findMany({
        where: {
          OR: [
            { isActive: true, updatedAt: { gte: since } },
            // A scheduled collection that just opened or closed.
            { isActive: true, startsAt: { gte: since, lte: now } },
            { isActive: true, endsAt: { gte: since, lte: now } },
          ],
        },
        select: { slug: true },
        take: 2_000,
      }),
      this.prisma.contentPage.findMany({
        where: {
          publishAt: { not: null },
          OR: [
            { updatedAt: { gte: since } },
            // A scheduled post that went live on its own (no edit to see).
            { publishAt: { gte: since, lte: now } },
          ],
        },
        select: { kind: true, slug: true },
        take: 2_000,
      }),
    ]);
    return {
      products: products.map((p) => p.slug),
      collections: collections.map((c) => c.slug),
      pages: pages.map((p) => ({ kind: p.kind, slug: p.slug })),
    };
  }
}
