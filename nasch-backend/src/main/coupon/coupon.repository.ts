import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class CouponRepository {
  constructor(private readonly prisma: PrismaService) {}

  all() {
    return this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
  }
  byCode(code: string) {
    return this.prisma.coupon.findUnique({ where: { code } });
  }
  byId(id: string) {
    return this.prisma.coupon.findUnique({ where: { id } });
  }
  create(data: Prisma.CouponUncheckedCreateInput) {
    return this.prisma.coupon.create({ data });
  }
  update(id: string, data: Prisma.CouponUncheckedUpdateInput) {
    return this.prisma.coupon.update({ where: { id }, data });
  }
  /** Times this customer (account, or guest key) has redeemed the coupon. */
  uses(couponId: string, who: { userId?: string; guestKey?: string }) {
    if (!who.userId && !who.guestKey) return Promise.resolve(0);
    return this.prisma.couponRedemption.count({
      where: {
        couponId,
        ...(who.userId ? { userId: who.userId } : { guestKey: who.guestKey }),
      },
    });
  }
}
