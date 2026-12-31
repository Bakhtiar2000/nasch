import { Injectable, NotFoundException } from '@nestjs/common';
import { CapacityService } from 'src/main/capacity/capacity.service';
import { CategoryService } from 'src/main/category/category.service';
import { SettingService } from 'src/main/setting/setting.service';
import {
  arrivalDay,
  cutoffAhead,
  dispatchDay,
  type DeliveryPromise,
} from './delivery-promise-rules';
import { DeliveryPromiseRepository } from './delivery-promise.repository';

/**
 * When a product can reach the customer (M-69, D-101), from the same rules
 * the checkout enforces: made-to-order dates come from `CapacityService` (lead
 * time, cut-off, closed days, daily room); in-stock items leave today before
 * the cut-off, and an arrival day is given only when the owner has set how
 * long couriers usually take.
 */
@Injectable()
export class DeliveryPromiseService {
  constructor(
    private readonly repo: DeliveryPromiseRepository,
    private readonly capacity: CapacityService,
    private readonly categories: CategoryService,
    private readonly settings: SettingService,
  ) {}

  async forProduct(
    slug: string,
    variantId?: string,
    now = new Date(),
  ): Promise<DeliveryPromise> {
    const p = await this.repo.variant(slug, variantId);
    if (!p || !(await this.categories.scopeIds(p.category.slug)))
      throw new NotFoundException('Product not found');
    const cutoffHour = await this.settings.get<number>('delivery.cutoffHour');
    const cutoff = cutoffAhead(now, cutoffHour);

    if (p.variant.stockQuantity === null) {
      const line = {
        productId: p.id,
        productTypeId: p.productTypeId,
        categoryId: p.categoryId,
        quantity: 1,
        madeToOrder: true,
        leadTimeHours: p.leadTimeHours,
      };
      const earliest =
        (await this.capacity.availableDates([line], now))[0] ?? null;
      // The cut-off matters only if ordering after it would give a later day.
      const later = cutoff
        ? ((await this.capacity.availableDates([line], cutoff))[0] ?? null)
        : null;
      return {
        kind: 'MADE_TO_ORDER',
        earliest,
        orderBy: cutoff && earliest && later !== earliest ? iso(cutoff) : null,
      };
    }

    if (p.variant.stockQuantity <= 0) return { kind: 'UNAVAILABLE' };
    const closed = new Set(
      (await this.capacity.blackouts(now)).map((b) => b.date),
    );
    const dispatch = dispatchDay(now, cutoffHour, closed);
    const [inside, outside] = await Promise.all([
      this.settings.get<number>('delivery.insideDhakaDays'),
      this.settings.get<number>('delivery.outsideDhakaDays'),
    ]);
    return {
      kind: 'IN_STOCK',
      dispatch,
      insideDhaka: arrivalDay(dispatch, inside),
      outsideDhaka: arrivalDay(dispatch, outside),
      // Before the cut-off it leaves today; after it, tomorrow at the earliest.
      orderBy: cutoff && !closed.has(dispatch) ? iso(cutoff) : null,
    };
  }
}

const iso = (d: Date) => d.toISOString();
