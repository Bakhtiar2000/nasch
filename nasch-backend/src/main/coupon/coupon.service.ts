import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { money, type Money } from 'src/utils/money';
import {
  COUPON_REFUSAL_MESSAGE,
  evaluateCoupon,
  type CouponResult,
} from './coupon-rules';
import { SaveCouponDto } from './coupon.dto';
import { CouponRepository } from './coupon.repository';

const dec = (v: number | null | undefined) =>
  v == null ? null : new Prisma.Decimal(v);

@Injectable()
export class CouponService {
  constructor(private readonly repo: CouponRepository) {}

  adminList() {
    return this.repo.all();
  }

  private data(dto: SaveCouponDto) {
    if (dto.type === 'PERCENT' && dto.value > 100)
      throw new HttpException(
        'A percentage coupon cannot be more than 100',
        HttpStatus.BAD_REQUEST,
      );
    if (dto.startsAt && dto.endsAt && dto.endsAt <= dto.startsAt)
      throw new HttpException(
        'The end date must be after the start date',
        HttpStatus.BAD_REQUEST,
      );
    return {
      code: dto.code,
      type: dto.type,
      value: new Prisma.Decimal(dto.type === 'FREE_DELIVERY' ? 0 : dto.value),
      minSubtotal: dec(dto.minSubtotal),
      maxDiscount: dec(dto.maxDiscount),
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      usageLimit: dto.usageLimit ?? null,
      perCustomerLimit: dto.perCustomerLimit ?? null,
      isActive: dto.isActive ?? true,
    };
  }

  async create(dto: SaveCouponDto) {
    if (await this.repo.byCode(dto.code))
      throw new HttpException(
        'A coupon with this code already exists',
        HttpStatus.CONFLICT,
      );
    return this.repo.create(this.data(dto));
  }

  async update(id: string, dto: SaveCouponDto) {
    const current = await this.repo.byId(id);
    if (!current)
      throw new HttpException('Coupon not found', HttpStatus.NOT_FOUND);
    const clash = await this.repo.byCode(dto.code);
    if (clash && clash.id !== id)
      throw new HttpException(
        'A coupon with this code already exists',
        HttpStatus.CONFLICT,
      );
    if (dto.usageLimit != null && dto.usageLimit < current.usedCount)
      throw new HttpException(
        `Already used ${current.usedCount} times; the limit cannot be lower`,
        HttpStatus.BAD_REQUEST,
      );
    return this.repo.update(id, this.data(dto));
  }

  /**
   * What a code is worth on this basket, or why it is refused. The order
   * transaction claims the usage afterwards; this is the friendly early check.
   */
  async evaluate(
    code: string,
    subtotal: Money,
    who: { userId?: string; guestKey?: string },
    now = new Date(),
  ): Promise<
    { couponId: string; code: string } & Extract<CouponResult, { ok: true }>
  > {
    const coupon = await this.repo.byCode(code.trim().toUpperCase());
    if (!coupon)
      throw new HttpException(
        'This coupon code is not valid',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    const result = evaluateCoupon(
      coupon,
      money(subtotal),
      now,
      await this.repo.uses(coupon.id, who),
    );
    if (!result.ok)
      throw new HttpException(
        COUPON_REFUSAL_MESSAGE[result.reason],
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    return { couponId: coupon.id, code: coupon.code, ...result };
  }
}
