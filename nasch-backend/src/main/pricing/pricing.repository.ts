import { Injectable } from '@nestjs/common';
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
}
