import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ShippingRepository {
  constructor(private readonly prisma: PrismaService) {}

  rates() {
    return this.prisma.shippingRate.findMany({
      orderBy: [{ scope: 'asc' }, { createdAt: 'asc' }],
    });
  }
  /** A thana with the chain above it, for rate lookup and the deliverable check. */
  place(thanaId: string) {
    return this.prisma.thana.findUnique({
      where: { id: thanaId },
      select: {
        id: true,
        isActive: true,
        districtId: true,
        district: {
          select: {
            isActive: true,
            divisionId: true,
            division: { select: { isActive: true } },
          },
        },
      },
    });
  }
  create(data: Prisma.ShippingRateUncheckedCreateInput) {
    return this.prisma.shippingRate.create({ data });
  }
  update(id: string, data: Prisma.ShippingRateUncheckedUpdateInput) {
    return this.prisma.shippingRate.update({ where: { id }, data });
  }
  remove(id: string) {
    return this.prisma.shippingRate.delete({ where: { id } });
  }
}
