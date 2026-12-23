import { Injectable } from '@nestjs/common';
import { ProductStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class WishlistRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest first. */
  async productIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { productId: true },
    });
    return rows.map((r) => r.productId);
  }

  count(userId: string) {
    return this.prisma.wishlistItem.count({ where: { userId } });
  }

  isPublic(productId: string) {
    return this.prisma.product.count({
      where: { id: productId, status: ProductStatus.ACTIVE },
    });
  }

  /** Idempotent: saving a product twice keeps one row. */
  add(userId: string, productId: string) {
    return this.prisma.wishlistItem.createMany({
      data: [{ userId, productId }],
      skipDuplicates: true,
    });
  }

  remove(userId: string, productId: string) {
    return this.prisma.wishlistItem.deleteMany({
      where: { userId, productId },
    });
  }
}
