import { Injectable } from '@nestjs/common';
import { ProductStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class DeliveryPromiseRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** A live product's variant: the one asked for, else the default. */
  async variant(slug: string, variantId?: string) {
    const p = await this.prisma.product.findFirst({
      where: { slug, status: ProductStatus.ACTIVE },
      select: {
        id: true,
        productTypeId: true,
        categoryId: true,
        leadTimeHours: true,
        category: { select: { slug: true } },
        variants: {
          where: {
            status: ProductStatus.ACTIVE,
            ...(variantId ? { id: variantId } : {}),
          },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
          take: 1,
          select: { id: true, stockQuantity: true },
        },
      },
    });
    return p && p.variants.length ? { ...p, variant: p.variants[0] } : null;
  }
}
