import { Injectable } from '@nestjs/common';
import { AccountStatus, ProductStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class StockAlertRepository {
  constructor(private readonly prisma: PrismaService) {}

  variant(variantId: string) {
    return this.prisma.productVariant.findUnique({
      where: { id: variantId },
      select: {
        id: true,
        status: true,
        stockQuantity: true,
        product: { select: { status: true } },
      },
    });
  }

  /** Asking again re-arms an alert that was already sent. */
  subscribe(userId: string, variantId: string) {
    return this.prisma.stockAlert.upsert({
      where: { userId_variantId: { userId, variantId } },
      create: { userId, variantId },
      update: { subscribedAt: new Date(), notifiedAt: null },
    });
  }

  unsubscribe(userId: string, variantId: string) {
    return this.prisma.stockAlert.deleteMany({ where: { userId, variantId } });
  }

  async waiting(userId: string): Promise<string[]> {
    const rows = await this.prisma.stockAlert.findMany({
      where: { userId, notifiedAt: null },
      select: { variantId: true },
    });
    return rows.map((r) => r.variantId);
  }

  /** Armed alerts whose variant can be bought again, oldest request first. */
  due(take: number) {
    return this.prisma.stockAlert.findMany({
      where: {
        notifiedAt: null,
        user: { status: AccountStatus.ACTIVE },
        variant: {
          status: ProductStatus.ACTIVE,
          stockQuantity: { gt: 0 },
          product: { status: ProductStatus.ACTIVE },
        },
      },
      orderBy: { subscribedAt: 'asc' },
      take,
      select: {
        id: true,
        subscribedAt: true,
        user: {
          select: { fullName: true, phone: true, email: true, locale: true },
        },
        variant: {
          select: {
            product: {
              select: {
                slug: true,
                translations: { select: { locale: true, name: true } },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Compare-and-set on the request it was sent for: a re-armed alert (new
   * `subscribedAt`) or one another worker sent is left alone.
   */
  async markSent(id: string, subscribedAt: Date, at: Date) {
    const r = await this.prisma.stockAlert.updateMany({
      where: { id, subscribedAt, notifiedAt: null },
      data: { notifiedAt: at },
    });
    return r.count === 1;
  }
}
