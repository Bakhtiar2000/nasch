import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { sameCustomer, type CouponCustomer } from './coupon-rules';

@Injectable()
export class CouponRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The console list: referral codes (one per customer, D-105) stay out of it. */
  all() {
    return this.prisma.coupon.findMany({
      where: { referrerId: null },
      orderBy: { createdAt: 'desc' },
    });
  }
  /** Orders this customer placed before that still stand (D-105). */
  earlierOrders(who: CouponCustomer): Promise<number> {
    const any: Prisma.OrderWhereInput[] = [];
    if (who.userId) any.push({ userId: who.userId });
    if (who.phone) any.push({ customerPhone: who.phone });
    if (!any.length) return Promise.resolve(0);
    return this.prisma.order.count({
      where: { OR: any, status: { notIn: ['CANCELLED', 'REJECTED'] } },
    });
  }
  /** Every phone a referrer is known by: the account's and their orders'. */
  async referrerPhones(userId: string): Promise<string[]> {
    const [user, orders] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { phone: true },
      }),
      this.prisma.order.findMany({
        where: { userId },
        select: { customerPhone: true },
        distinct: ['customerPhone'],
      }),
    ]);
    return [
      ...(user?.phone ? [user.phone] : []),
      ...orders.map((o) => o.customerPhone),
    ];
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
  /** Times this customer (account, phone, address or browser) redeemed it. */
  async uses(couponId: string, who: CouponCustomer): Promise<number> {
    const any = sameCustomer(who);
    if (!any) return 0;
    return this.prisma.couponRedemption.count({
      where: { couponId, OR: any },
    });
  }
}
