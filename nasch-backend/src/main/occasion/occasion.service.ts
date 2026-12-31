import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { dhakaDate } from 'src/common/dhaka-time';
import { runJob } from 'src/common/metrics';
import { runsSchedulers } from 'src/common/schedulers';
import { NotificationService } from 'src/main/notification/notification.service';
import { OCCASION_REMINDER } from 'src/main/notification/notification-templates';
import { firstName } from 'src/main/stock-alert/stock-alert-rules';
import {
  DEFAULT_DAYS_BEFORE,
  MAX_OCCASIONS,
  dueOccasion,
  spokenDate,
  validDay,
} from './occasion-rules';
import { CreateOccasionDto } from './occasion.dto';
import { OccasionRepository } from './occasion.repository';

const SWEEP_MS = 3 * 60 * 60_000;
const FIRST_RUN_DELAY_MS = 5 * 60_000;

/**
 * Occasion reminders (M-68, D-100): a customer names a date ("Amma's
 * birthday, 14 March") and is texted (or emailed) a few days before it, once
 * a year. Asking is the consent; deleting the reminder stops it.
 */
@Injectable()
export class OccasionService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(OccasionService.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;

  constructor(
    private readonly repo: OccasionRepository,
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    // Tests drive `sweep` themselves.
    if (this.config.get<string>('NOTIFICATIONS_SWEEP') === 'off') return;
    if (!runsSchedulers(this.config)) return;
    const run = () =>
      void runJob('occasion-reminders', this.logger, () => this.sweep());
    this.first = setTimeout(run, FIRST_RUN_DELAY_MS);
    this.timer = setInterval(run, SWEEP_MS);
    this.first.unref();
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  list(userId: string) {
    return this.repo.list(userId);
  }

  async create(userId: string, dto: CreateOccasionDto) {
    if (!validDay(dto.month, dto.day))
      throw new HttpException(
        'That day does not exist in that month',
        HttpStatus.BAD_REQUEST,
      );
    const row = await this.repo.create(
      userId,
      {
        label: dto.label,
        month: dto.month,
        day: dto.day,
        daysBefore: dto.daysBefore ?? DEFAULT_DAYS_BEFORE,
      },
      MAX_OCCASIONS,
    );
    if (!row)
      throw new HttpException(
        `You can keep up to ${MAX_OCCASIONS} reminders. Delete one to add another.`,
        HttpStatus.CONFLICT,
      );
    return row;
  }

  async remove(userId: string, id: string) {
    const { count } = await this.repo.remove(userId, id);
    if (!count)
      throw new HttpException('Reminder not found', HttpStatus.NOT_FOUND);
  }

  /**
   * Queue every reminder due today (a Dhaka day). Returns how many were
   * queued. Safe to run often and on several instances: the outbox key is
   * one per reminder per occasion year, and the year is recorded by
   * compare-and-set.
   */
  async sweep(now = new Date()): Promise<number> {
    const today = dhakaDate(now);
    const month = Number(today.slice(5, 7));
    // At most 14 days ahead: this month or the next.
    const rows = await this.repo.inMonths([month, (month % 12) + 1]);
    const base =
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    let queued = 0;
    for (const r of rows) {
      const due = dueOccasion(r, today);
      if (!due) continue;
      const { user } = r;
      const channel = user.phone ? 'SMS' : user.email ? 'EMAIL' : null;
      if (channel) {
        await this.notifications.notify({
          key: `occasion:${r.id}:${due.year}`,
          channel,
          to: channel === 'SMS' ? user.phone! : user.email!,
          template: OCCASION_REMINDER,
          locale: user.locale,
          data: {
            name: firstName(user.fullName),
            label: r.label,
            date: spokenDate(due.date),
            daysLeft: due.daysLeft,
            link: `${base}/shop`,
            manage: `${base}/account/occasions`,
          },
        });
        queued++;
      }
      await this.repo.markSent(r.id, due.year);
    }
    if (queued) this.logger.log(`Occasion reminders: ${queued} queued`);
    return queued;
  }
}
