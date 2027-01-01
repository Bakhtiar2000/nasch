import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { analyticsSecret } from 'src/common/link-secrets';
import {
  UserRole,
  VisitorLinkSource,
  type AnalyticsEventName,
  type Locale,
  type Prisma,
} from 'src/generated/prisma';
import type { Money } from 'src/utils/money';
import {
  anonymousKey,
  attributionOf,
  isBot,
  landingPath,
  normalizeTouch,
  type Touch,
} from './attribution';
import type {
  AttributionDto,
  EventBatchDto,
  WebVitalBatchDto,
} from './analytics.dto';
import { plausible, rate, vitalRoute } from './web-vitals';
import { AnalyticsRepository } from './analytics.repository';

/**
 * An attention event without its measure says nothing; any other event needs
 * no measure.
 */
const measured = (e: EventBatchDto['events'][number]) =>
  e.name === 'scroll'
    ? e.scrollPercent !== undefined
    : e.name === 'user_engagement'
      ? e.engagedSeconds !== undefined
      : true;

/** Server-only events: what reports count as money and leads. */
type ServerEvent = Extract<
  AnalyticsEventName,
  'purchase' | 'refund' | 'generate_lead' | 'subscribe_newsletter'
>;

export interface OrderAttribution {
  attribution: Prisma.InputJsonValue | undefined;
  trafficSource: string | null;
  trafficMedium: string | null;
  trafficCampaign: string | null;
  visitorKey: string | null;
  sessionKey: string | null;
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly config: ConfigService,
  ) {}

  private get secret() {
    return analyticsSecret((name) => this.config.get<string>(name));
  }

  private get ownHost(): string | null {
    try {
      return new URL(this.config.get<string>('FRONTEND_URL') ?? '').hostname
        .toLowerCase()
        .replace(/^www\./, '');
    } catch {
      return null;
    }
  }

  /** The stored key for a browser's visitor id; null for a malformed one. */
  visitorKeyOf(visitorId: string | undefined): string | null {
    return anonymousKey(this.secret, visitorId);
  }

  /** Browser events. Bots are dropped; nothing here can claim money. */
  async ingest(batch: EventBatchDto, userAgent: string | undefined) {
    if (isBot(userAgent)) return { accepted: 0 };
    const visitorKey = anonymousKey(this.secret, batch.visitorId);
    const sessionKey = anonymousKey(this.secret, batch.sessionId);
    const touch = batch.touch
      ? normalizeTouch(batch.touch, this.ownHost)
      : null;
    const rows = batch.events.filter(measured).map((e) => ({
      name: e.name,
      visitorKey,
      sessionKey,
      path: landingPath(e.path),
      locale: e.locale ?? null,
      productId: e.productId ?? null,
      quantity: e.quantity ?? null,
      searchTerm: e.searchTerm?.trim().slice(0, 100) || null,
      listName: e.listName?.trim().slice(0, 100) || null,
      scrollPercent: e.name === 'scroll' ? e.scrollPercent! : null,
      engagedSeconds: e.name === 'user_engagement' ? e.engagedSeconds! : null,
      source: touch?.source ?? null,
      medium: touch?.medium ?? null,
      campaign: touch?.campaign ?? null,
    }));
    if (rows.length) await this.repo.insert(rows);
    return { accepted: rows.length };
  }

  /**
   * A signed-in customer's browser is theirs from now on (D-114): its events,
   * before and after, show under their name in the console. Staff browsing the
   * shop are not visitors, so their browsers are never linked.
   */
  async identify(
    user: { id: string; role: UserRole },
    visitorId: string,
  ): Promise<{ linked: boolean }> {
    if (user.role !== UserRole.CUSTOMER) return { linked: false };
    const visitorKey = anonymousKey(this.secret, visitorId);
    if (!visitorKey) return { linked: false };
    await this.repo.linkVisitor(
      visitorKey,
      { userId: user.id },
      VisitorLinkSource.SIGN_IN,
    );
    return { linked: true };
  }

  /**
   * Real-visitor page speed (D-86). The route must be a known pattern, the
   * value plausible; the rating is ours. Robots' numbers are not visitors'.
   */
  async ingestVitals(batch: WebVitalBatchDto, userAgent: string | undefined) {
    if (isBot(userAgent)) return { accepted: 0 };
    const rows = batch.samples
      .filter((v) => plausible(v.name, v.value))
      .map((v) => ({
        metric: v.name,
        value: v.value,
        rating: rate(v.name, v.value),
        route: vitalRoute(v.route),
        device: v.device,
      }));
    if (rows.length) await this.repo.insertVitals(rows);
    return { accepted: rows.length };
  }

  /** What an order stores about where its customer came from. */
  orderAttribution(dto: AttributionDto | undefined): OrderAttribution {
    const a = dto ? attributionOf(dto.first, dto.last, this.ownHost) : null;
    return {
      attribution: a ? (a as unknown as Prisma.InputJsonValue) : undefined,
      trafficSource: a?.last.source ?? null,
      trafficMedium: a?.last.medium ?? null,
      trafficCampaign: a?.last.campaign ?? null,
      visitorKey: anonymousKey(this.secret, dto?.visitorId),
      sessionKey: anonymousKey(this.secret, dto?.sessionId),
    };
  }

  /**
   * A server event. Best effort: analytics never fails the action that
   * caused it, so this logs and carries on.
   */
  async record(
    name: ServerEvent,
    data: {
      orderId?: string;
      value?: Money;
      currency?: string;
      locale?: Locale;
      visitorKey?: string | null;
      sessionKey?: string | null;
      touch?: Pick<Touch, 'source' | 'medium' | 'campaign'> | null;
      /** purchase: whose order it was, to link the browser (D-114). */
      userId?: string | null;
    } = {},
  ) {
    try {
      await this.repo.insert([
        {
          name,
          orderId: data.orderId ?? null,
          value: data.value ?? null,
          currency: data.value ? (data.currency ?? 'BDT') : null,
          locale: data.locale ?? null,
          visitorKey: data.visitorKey ?? null,
          sessionKey: data.sessionKey ?? null,
          source: data.touch?.source ?? null,
          medium: data.touch?.medium ?? null,
          campaign: data.touch?.campaign ?? null,
        },
      ]);
    } catch (e) {
      this.logger.error(
        `Analytics ${name} not recorded: ${e instanceof Error ? e.message : 'unknown'}`,
      );
    }
    // The browser that ordered belongs to the account, or to the guest whose
    // name and phone are on the order. Best effort, like the event.
    if (name === 'purchase' && data.visitorKey && data.orderId) {
      try {
        await this.repo.linkVisitor(
          data.visitorKey,
          data.userId ? { userId: data.userId } : { orderId: data.orderId },
          VisitorLinkSource.ORDER,
        );
      } catch (e) {
        this.logger.error(
          `Visitor not linked to order: ${e instanceof Error ? e.message : 'unknown'}`,
        );
      }
    }
  }
}
