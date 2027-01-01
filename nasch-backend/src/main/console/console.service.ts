import { Injectable } from '@nestjs/common';
import { addDays, asDbDate, dhakaDate } from 'src/common/dhaka-time';
import { ReportService } from 'src/main/report/report.service';
import { ConsoleRepository } from './console.repository';
import {
  EXPIRY_WINDOW_DAYS,
  partsFor,
  type ConsoleSummary,
} from './console-summary';

/** What needs doing, for the console home and the menu badges (D-109). */
@Injectable()
export class ConsoleService {
  constructor(
    private readonly repo: ConsoleRepository,
    private readonly reports: ReportService,
  ) {}

  async summary(
    permissions: readonly string[] | undefined,
    now = new Date(),
  ): Promise<ConsoleSummary> {
    const parts = new Set(partsFor(permissions));
    const when = <T>(on: boolean, fn: () => Promise<T>) =>
      on ? fn() : Promise.resolve(undefined);

    const [orders, returns, stock, moderation, leads, today] =
      await Promise.all([
        when(parts.has('orders'), async () => {
          const [toConfirm, held, cashToCollect] = await Promise.all([
            this.repo.ordersToConfirm(),
            this.repo.ordersHeld(),
            this.repo.cashToCollect(),
          ]);
          return { toConfirm, held, cashToCollect };
        }),
        when(parts.has('returns'), async () => ({
          requested: await this.repo.returnsRequested(),
        })),
        when(parts.has('stock'), async () => {
          const before = asDbDate(addDays(dhakaDate(now), EXPIRY_WINDOW_DAYS));
          const [low, expiringLots] = await Promise.all([
            this.repo.lowStock(),
            this.repo.expiringLots(before),
          ]);
          return { low, expiringLots, expiryWindowDays: EXPIRY_WINDOW_DAYS };
        }),
        when(parts.has('moderation'), async () => {
          const [reviews, questions] = await Promise.all([
            this.repo.reviewsPending(),
            this.repo.questionsPending(),
          ]);
          return { reviews, questions };
        }),
        when(parts.has('leads'), async () => ({
          new: await this.repo.leadsNew(),
        })),
        when(parts.has('today'), () => this.reports.today(now)),
      ]);

    return {
      ...(orders && { orders }),
      ...(returns && { returns }),
      ...(stock && { stock }),
      ...(moderation && { moderation }),
      ...(leads && { leads }),
      ...(today && { today }),
    };
  }
}
