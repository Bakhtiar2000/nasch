import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import type { RewardOutcome } from './referral-rules';

/** A delivered order that used a referral code and has not been settled. */
export interface Candidate {
  orderId: string;
  orderUserId: string | null;
  customerPhone: string;
  referrerId: string;
}

export interface RewardCoupon {
  code: string;
  value: Prisma.Decimal;
  minSubtotal: Prisma.Decimal | null;
  endsAt: Date;
}

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class ReferralRepository {
  constructor(private readonly prisma: PrismaService) {}

  codeOf(userId: string) {
    return this.prisma.coupon.findUnique({
      where: { referrerId: userId },
      select: { code: true, isActive: true },
    });
  }

  /** The user's referral code; null when the code was taken (try another). */
  async createCode(userId: string, code: string) {
    try {
      return await this.prisma.coupon.create({
        data: {
          code,
          referrerId: userId,
          // The terms come from the referral settings; these keep the row
          // harmless if it is ever read as a plain coupon.
          type: 'PERCENT',
          value: 0,
          perCustomerLimit: 1,
        },
        select: { code: true, isActive: true },
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      // Another request made this user's code first: that one stands.
      const mine = await this.codeOf(userId);
      if (mine) return mine;
      return null;
    }
  }

  /** What the user's code has earned, newest first. */
  rewards(userId: string) {
    return this.prisma.referralReward.findMany({
      where: { referrerId: userId, outcome: 'REWARDED' },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        amount: true,
        createdAt: true,
        coupon: { select: { code: true, endsAt: true, usedCount: true } },
      },
    });
  }

  /** Orders placed with the user's code that are still on their way. */
  pending(userId: string): Promise<number> {
    return this.prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n
      FROM "coupon_redemptions" r
      JOIN "coupons" c ON c."id" = r."couponId"
      JOIN "orders" o ON o."id" = r."orderId"
      WHERE c."referrerId" = ${userId}
        AND o."status" NOT IN ('CANCELLED', 'REJECTED', 'RETURNED')
        AND NOT EXISTS (
          SELECT 1 FROM "referral_rewards" w WHERE w."orderId" = o."id")`.then(
      (rows) => rows[0]?.n ?? 0,
    );
  }

  /** Referred orders delivered at or before `deliveredBy` and still delivered. */
  candidates(deliveredBy: Date, limit = 200) {
    return this.prisma.$queryRaw<Candidate[]>`
      SELECT o."id" AS "orderId", o."userId" AS "orderUserId",
             o."customerPhone", c."referrerId"
      FROM "coupon_redemptions" r
      JOIN "coupons" c ON c."id" = r."couponId"
      JOIN "orders" o ON o."id" = r."orderId"
      WHERE c."referrerId" IS NOT NULL
        AND o."status" = 'DELIVERED'
        AND NOT EXISTS (
          SELECT 1 FROM "referral_rewards" w WHERE w."orderId" = o."id")
        AND (
          SELECT MAX(e."createdAt") FROM "order_events" e
          WHERE e."orderId" = o."id" AND e."toStatus" = 'DELIVERED'
        ) <= ${deliveredBy}
      ORDER BY o."placedAt"
      LIMIT ${limit}`;
  }

  /**
   * Settle one referred order, once: the outcome row and (when rewarded) the
   * referrer's coupon are written together. The lock serialises settlements
   * for the same referred customer and the same referrer, so "once per
   * customer" and "so many a month" hold across instances. Returns null when
   * another run settled it first.
   */
  settle(
    c: Candidate,
    refereeKey: string,
    decide: (facts: {
      referrerActive: boolean;
      own: boolean;
      refereeRewardedBefore: boolean;
      rewardsThisMonth: number;
    }) => RewardOutcome,
    monthStart: Date,
    coupon: () => RewardCoupon,
  ) {
    return this.prisma
      .$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'referral:' + c.referrerId}))`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'referee:' + refereeKey}))`;
        if (
          await tx.referralReward.findUnique({ where: { orderId: c.orderId } })
        )
          return null;
        const [referrer, rewardedBefore, thisMonth] = await Promise.all([
          tx.user.findUnique({
            where: { id: c.referrerId },
            select: { phone: true, email: true, fullName: true, status: true },
          }),
          tx.referralReward.count({
            where: { refereeKey, outcome: 'REWARDED' },
          }),
          tx.referralReward.count({
            where: {
              referrerId: c.referrerId,
              outcome: 'REWARDED',
              createdAt: { gte: monthStart },
            },
          }),
        ]);
        const own =
          c.orderUserId === c.referrerId ||
          (!!referrer?.phone && referrer.phone === c.customerPhone);
        const outcome = decide({
          referrerActive: referrer?.status === 'ACTIVE',
          own,
          refereeRewardedBefore: rewardedBefore > 0,
          rewardsThisMonth: thisMonth,
        });
        const made =
          outcome === 'REWARDED'
            ? await tx.coupon.create({
                data: {
                  ...coupon(),
                  type: 'FIXED',
                  usageLimit: 1,
                  perCustomerLimit: 1,
                },
                select: {
                  id: true,
                  code: true,
                  value: true,
                  endsAt: true,
                  minSubtotal: true,
                },
              })
            : null;
        await tx.referralReward.create({
          data: {
            orderId: c.orderId,
            referrerId: c.referrerId,
            refereeKey,
            outcome,
            couponId: made?.id ?? null,
            amount: made?.value ?? null,
          },
        });
        return { outcome, coupon: made, referrer };
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e)) return null;
        throw e;
      });
  }
}
