import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { money, type Money } from 'src/utils/money';
import { SaveShippingRateDto } from './shipping.dto';
import { ShippingRepository } from './shipping.repository';
import { deliveryFee, deliverySummary, pickRate } from './shipping-rules';

export interface Quote {
  fee: Money;
  districtId: string;
  divisionId: string;
}

@Injectable()
export class ShippingService {
  constructor(private readonly repo: ShippingRepository) {}

  /** Can we deliver there, and for how much. Quote and charge both come from here. */
  async quote(
    thanaId: string,
    subtotal: Money,
    weightGrams: number,
    freeDelivery = false,
  ): Promise<Quote> {
    const place = await this.repo.place(thanaId);
    if (
      !place ||
      !place.isActive ||
      !place.district.isActive ||
      !place.district.division.isActive
    )
      throw new HttpException(
        'We do not deliver to this area yet',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    const rate = pickRate(await this.repo.rates(), {
      thanaId,
      districtId: place.districtId,
      divisionId: place.district.divisionId,
    });
    if (!rate)
      throw new HttpException(
        'Delivery is not set up for this area yet',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    return {
      fee: freeDelivery ? money(0) : deliveryFee(rate, subtotal, weightGrams),
      districtId: place.districtId,
      divisionId: place.district.divisionId,
    };
  }

  list() {
    return this.repo.rates();
  }

  /** What delivery costs in general (public: search engines, shopping feeds). */
  async summary() {
    return deliverySummary(await this.repo.rates());
  }

  private data(dto: SaveShippingRateDto) {
    const target =
      dto.scope === 'THANA'
        ? { thanaId: dto.thanaId }
        : dto.scope === 'DISTRICT'
          ? { districtId: dto.districtId }
          : dto.scope === 'DIVISION'
            ? { divisionId: dto.divisionId }
            : {};
    const key = Object.values(target)[0];
    if (dto.scope !== 'DEFAULT' && !key)
      throw new HttpException(
        `A ${dto.scope.toLowerCase()} rate needs its ${dto.scope.toLowerCase()}`,
        HttpStatus.BAD_REQUEST,
      );
    return {
      scope: dto.scope,
      divisionId: null,
      districtId: null,
      thanaId: null,
      ...target,
      fee: new Prisma.Decimal(dto.fee),
      extraPerKg: new Prisma.Decimal(dto.extraPerKg ?? 0),
      freeOverSubtotal:
        dto.freeOverSubtotal == null
          ? null
          : new Prisma.Decimal(dto.freeOverSubtotal),
      isActive: dto.isActive ?? true,
    };
  }

  create(dto: SaveShippingRateDto) {
    return this.repo.create(this.data(dto));
  }
  update(id: string, dto: SaveShippingRateDto) {
    return this.repo.update(id, this.data(dto));
  }
  async remove(id: string) {
    await this.repo.remove(id);
  }
}
