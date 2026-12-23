import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { addDays, dhakaDate, isIsoDate } from 'src/common/dhaka-time';
import { SettingService } from 'src/main/setting/setting.service';
import type { CapacityClaim } from './capacity-ledger';
import { BlackoutDto, SaveCapacityRuleDto } from './capacity.dto';
import { CapacityRepository } from './capacity.repository';
import {
  DATE_REFUSAL_MESSAGE,
  checkDate,
  selectableDates,
  type DateRules,
} from './delivery-rules';

export interface CapacityLine {
  productId: string;
  productTypeId: string;
  categoryId: string;
  quantity: number;
  madeToOrder: boolean;
  leadTimeHours: number;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class CapacityService {
  constructor(
    private readonly repo: CapacityRepository,
    private readonly settings: SettingService,
  ) {}

  needsDate = (lines: CapacityLine[]) => lines.some((l) => l.madeToOrder);

  private async dateRules(
    lines: CapacityLine[],
    now: Date,
  ): Promise<DateRules> {
    const maxDaysAhead = await this.settings.get<number>(
      'delivery.maxDaysAhead',
    );
    const today = dhakaDate(now);
    const blackout = await this.repo.blackouts(
      today,
      addDays(today, maxDaysAhead + 60),
    );
    return {
      leadTimeHours: Math.max(
        0,
        ...lines.filter((l) => l.madeToOrder).map((l) => l.leadTimeHours),
      ),
      cutoffHour: await this.settings.get<number>('delivery.cutoffHour'),
      maxDaysAhead,
      blackout: new Set(blackout.map((b) => day(b.date))),
    };
  }

  /** How much of each capacity rule this basket needs (made-to-order lines only). */
  async claimsFor(lines: CapacityLine[]): Promise<CapacityClaim[]> {
    const made = lines.filter((l) => l.madeToOrder);
    if (!made.length) return [];
    const rules = await this.repo.rulesFor({
      productIds: made.map((l) => l.productId),
      typeIds: made.map((l) => l.productTypeId),
      categoryIds: made.map((l) => l.categoryId),
    });
    return rules
      .map((r) => ({
        ruleId: r.id,
        ruleName: r.name,
        dailyMax: r.dailyMax,
        quantity: made
          .filter((l) =>
            r.scope === 'PRODUCT'
              ? l.productId === r.productId
              : r.scope === 'PRODUCT_TYPE'
                ? l.productTypeId === r.productTypeId
                : l.categoryId === r.categoryId,
          )
          .reduce((n, l) => n + l.quantity, 0),
      }))
      .filter((c) => c.quantity > 0);
  }

  /** Dates the customer may choose for this basket: in the window, open, with room. */
  async availableDates(
    lines: CapacityLine[],
    now = new Date(),
  ): Promise<string[]> {
    if (!this.needsDate(lines)) return [];
    const rules = await this.dateRules(lines, now);
    const dates = selectableDates(now, rules);
    const claims = await this.claimsFor(lines);
    if (!claims.length || !dates.length) return dates;
    const used = await this.repo.usage(
      claims.map((c) => c.ruleId),
      dates[0],
      dates[dates.length - 1],
    );
    const usedOf = new Map(
      used.map((u) => [`${u.ruleId}|${day(u.date)}`, u.used]),
    );
    return dates.filter((d) =>
      claims.every(
        (c) => (usedOf.get(`${c.ruleId}|${d}`) ?? 0) + c.quantity <= c.dailyMax,
      ),
    );
  }

  /**
   * Check a chosen date before the order transaction (friendly errors). The
   * transaction's conditional claim is what actually prevents overbooking.
   */
  async validate(
    date: string | undefined,
    lines: CapacityLine[],
    now = new Date(),
  ): Promise<{ date: string | null; claims: CapacityClaim[] }> {
    if (!this.needsDate(lines)) return { date: null, claims: [] };
    if (!date || !isIsoDate(date))
      throw new HttpException(
        'Choose a delivery date for the made-to-order items',
        HttpStatus.BAD_REQUEST,
      );
    const refusal = checkDate(date, now, await this.dateRules(lines, now));
    if (refusal)
      throw new HttpException(
        DATE_REFUSAL_MESSAGE[refusal],
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    return { date, claims: await this.claimsFor(lines) };
  }

  // ---- console -------------------------------------------------------------

  rules() {
    return this.repo.allRules();
  }

  private async ruleData(dto: SaveCapacityRuleDto) {
    const target =
      dto.scope === 'PRODUCT'
        ? dto.productId
        : dto.scope === 'PRODUCT_TYPE'
          ? dto.productTypeId
          : dto.categoryId;
    if (!target || !(await this.repo.targetExists(dto.scope, target)))
      throw new HttpException(
        `Choose the ${dto.scope.toLowerCase().replace('_', ' ')} this rule limits`,
        HttpStatus.BAD_REQUEST,
      );
    return {
      name: dto.name,
      scope: dto.scope,
      productId: dto.scope === 'PRODUCT' ? target : null,
      productTypeId: dto.scope === 'PRODUCT_TYPE' ? target : null,
      categoryId: dto.scope === 'CATEGORY' ? target : null,
      dailyMax: dto.dailyMax,
      isActive: dto.isActive ?? true,
    };
  }

  async createRule(dto: SaveCapacityRuleDto) {
    return this.repo.createRule(await this.ruleData(dto));
  }

  async updateRule(id: string, dto: SaveCapacityRuleDto) {
    if (!(await this.repo.ruleById(id)))
      throw new HttpException('Rule not found', HttpStatus.NOT_FOUND);
    return this.repo.updateRule(id, await this.ruleData(dto));
  }

  async usage(id: string, from: string, to: string) {
    const rule = await this.repo.ruleById(id);
    if (!rule) throw new HttpException('Rule not found', HttpStatus.NOT_FOUND);
    if (to < from || addDays(from, 92) < to)
      throw new HttpException(
        'Choose a range of at most three months',
        HttpStatus.BAD_REQUEST,
      );
    const used = await this.repo.usage([id], from, to);
    return {
      rule,
      days: used.map((u) => ({
        date: day(u.date),
        used: u.used,
        left: Math.max(0, rule.dailyMax - u.used),
      })),
    };
  }

  async blackouts(now = new Date()) {
    const today = dhakaDate(now);
    return (await this.repo.blackouts(today, addDays(today, 366))).map((b) => ({
      id: b.id,
      date: day(b.date),
      reason: b.reason,
    }));
  }

  async addBlackout(dto: BlackoutDto) {
    if (!isIsoDate(dto.date))
      throw new HttpException(
        'That is not a calendar date',
        HttpStatus.BAD_REQUEST,
      );
    if (await this.repo.blackoutTaken(dto.date))
      throw new HttpException(
        'That day is already closed',
        HttpStatus.CONFLICT,
      );
    const b = await this.repo.addBlackout(dto.date, dto.reason);
    return { id: b.id, date: dto.date, reason: b.reason };
  }

  async removeBlackout(id: string) {
    await this.repo.removeBlackout(id);
  }
}
