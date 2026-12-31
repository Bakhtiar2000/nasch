import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { linkKeys } from 'src/common/link-secrets';
import {
  AuditAction,
  ConsentChannel,
  ConsentSource,
  ConsentStatus,
  SubscriberStatus,
  type Locale,
} from 'src/generated/prisma';
import { AuditService, type AuditOrigin } from 'src/main/audit/audit.service';
import { AnalyticsService } from 'src/main/analytics/analytics.service';
import { NotificationService } from 'src/main/notification/notification.service';
import { NEWSLETTER_CONFIRM } from 'src/main/notification/notification-templates';
import { toCsv } from 'src/utils/csv';
import {
  CONFIRM_TTL_MS,
  confirmUrl,
  consentSubject,
  hashToken,
  isGranted,
  newToken,
  unsubscribeMatches,
  unsubscribeToken,
  unsubscribeUrl,
} from './consent-rules';
import { MarketingPreferencesDto, SubscriberQueryDto } from './consent.dto';
import { ConsentRepository } from './consent.repository';

const PAGE = 50;
/** Same answer whatever the address's state: no way to probe who subscribed. */
const SUBSCRIBE_ANSWER = { received: true };

/**
 * Promotional consent (M-37). The only answer to "may we send this person a
 * promotion?" is `canSend` / `filterSendable`: the latest consent row for the
 * channel and address, GRANTED. Transactional messages (orders, a requested
 * back-in-stock alert) do not ask; promotions always do.
 */
@Injectable()
export class ConsentService {
  constructor(
    private readonly repo: ConsentRepository,
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
    private readonly analytics: AnalyticsService,
    private readonly audit: AuditService,
  ) {}

  private get links() {
    return linkKeys((name) => this.config.get<string>(name));
  }
  private get base() {
    return this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
  }

  async canSend(channel: ConsentChannel, raw: string) {
    const subject = consentSubject(channel, raw);
    return !!subject && isGranted(await this.repo.latest(channel, subject));
  }

  /** The addresses in `raw` that may receive a promotion now. */
  async filterSendable(channel: ConsentChannel, raw: string[]) {
    const subjects = [
      ...new Set(raw.flatMap((r) => consentSubject(channel, r) ?? [])),
    ];
    const latest = await this.repo.latestMany(channel, subjects);
    return subjects.filter((s) => latest.get(s) === ConsentStatus.GRANTED);
  }

  /** An unsubscribe link for a promotional email; every one must carry it. */
  unsubscribeLink(email: string) {
    const e = email.toLowerCase();
    return unsubscribeUrl(this.base, e, unsubscribeToken(this.links.sign, e));
  }

  // ---- newsletter (double opt-in) ----------------------------------------

  async subscribe(email: string, locale: Locale, honeypot?: string) {
    if (honeypot) return SUBSCRIBE_ANSWER;
    const subject = consentSubject('EMAIL', email);
    if (!subject)
      throw new HttpException('Enter a valid email', HttpStatus.BAD_REQUEST);
    const current = await this.repo.subscriber(subject);
    // Already confirmed and still consenting: nothing to send.
    if (
      current?.status === SubscriberStatus.CONFIRMED &&
      (await this.canSend(ConsentChannel.EMAIL, subject))
    )
      return SUBSCRIBE_ANSWER;
    const token = newToken();
    const hash = hashToken(token);
    await this.repo.pending(
      subject,
      locale,
      hash,
      new Date(Date.now() + CONFIRM_TTL_MS),
    );
    await this.notifications.notify({
      key: `newsletter:confirm:${hash}`,
      channel: 'EMAIL',
      to: subject,
      template: NEWSLETTER_CONFIRM,
      locale,
      data: { link: confirmUrl(this.base, token) },
    });
    return SUBSCRIBE_ANSWER;
  }

  async confirm(token: string) {
    const hash = hashToken(token);
    const sub = await this.repo.subscriberByToken(hash);
    const gone = () =>
      new HttpException(
        'This link has expired or was already used. Sign up again to get a new one.',
        HttpStatus.GONE,
      );
    if (!sub || !sub.tokenExpiresAt || sub.tokenExpiresAt < new Date())
      throw gone();
    if (!(await this.repo.confirm(sub.id, hash, sub.email, new Date())))
      throw gone();
    // Counted on confirmation: an unconfirmed sign-up is not a subscriber.
    await this.analytics.record('subscribe_newsletter');
    return { confirmed: true };
  }

  async unsubscribe(email: string, token: string) {
    const subject = consentSubject('EMAIL', email);
    if (!subject || !unsubscribeMatches(this.links.verify, subject, token))
      throw new HttpException(
        'This unsubscribe link is not valid',
        HttpStatus.BAD_REQUEST,
      );
    // Idempotent: a second click records nothing new.
    if (await this.canSend(ConsentChannel.EMAIL, subject))
      await this.repo.unsubscribe(
        subject,
        ConsentSource.UNSUBSCRIBE_LINK,
        null,
      );
    return { unsubscribed: true };
  }

  // ---- account preferences -----------------------------------------------

  async preferences(userId: string) {
    const u = await this.repo.user(userId);
    if (!u) throw new HttpException('Account not found', HttpStatus.NOT_FOUND);
    const email = u.email ? consentSubject('EMAIL', u.email) : null;
    return {
      email: email
        ? {
            address: email,
            verified: !!u.emailVerifiedAt,
            granted: await this.canSend(ConsentChannel.EMAIL, email),
          }
        : null,
      sms: u.phone
        ? {
            phone: u.phone,
            verified: !!u.phoneVerifiedAt,
            granted: await this.canSend(ConsentChannel.SMS, u.phone),
          }
        : null,
    };
  }

  /**
   * Only for a verified address: consent given for an address nobody proved
   * they own could be someone else's inbox.
   */
  async setPreferences(userId: string, dto: MarketingPreferencesDto) {
    const u = await this.repo.user(userId);
    if (!u) throw new HttpException('Account not found', HttpStatus.NOT_FOUND);
    const change = async (
      channel: ConsentChannel,
      raw: string | null,
      verified: boolean,
      want: boolean | undefined,
    ) => {
      if (want === undefined) return;
      const subject = raw ? consentSubject(channel, raw) : null;
      if (!subject)
        throw new HttpException(
          channel === 'EMAIL'
            ? 'Add an email address to your account first'
            : 'Add a mobile number to your account first',
          HttpStatus.CONFLICT,
        );
      const now = await this.canSend(channel, subject);
      if (now === want) return;
      if (want && !verified)
        throw new HttpException(
          channel === 'EMAIL'
            ? 'Verify your email address first'
            : 'Verify your mobile number first',
          HttpStatus.CONFLICT,
        );
      if (!want && channel === ConsentChannel.EMAIL)
        await this.repo.unsubscribe(subject, ConsentSource.ACCOUNT, userId);
      else
        await this.repo.append({
          channel,
          subject,
          status: want ? ConsentStatus.GRANTED : ConsentStatus.WITHDRAWN,
          source: ConsentSource.ACCOUNT,
          userId,
        });
    };
    await change(ConsentChannel.EMAIL, u.email, !!u.emailVerifiedAt, dto.email);
    await change(ConsentChannel.SMS, u.phone, !!u.phoneVerifiedAt, dto.sms);
    return this.preferences(userId);
  }

  // ---- console -----------------------------------------------------------

  async subscribers(q: SubscriberQueryDto) {
    const page = q.pageNumber ?? 1;
    const { rows, total, counts } = await this.repo.subscribers(
      q.status,
      (page - 1) * PAGE,
      PAGE,
    );
    return {
      rows,
      counts: Object.fromEntries(
        counts.map((c) => [
          c.status,
          typeof c._count === 'object' ? (c._count._all ?? 0) : 0,
        ]),
      ),
      meta: {
        pageNumber: page,
        pageSize: PAGE,
        totalPages: Math.max(1, Math.ceil(total / PAGE)),
        totalCount: total,
      },
    };
  }

  /** Confirmed addresses whose latest consent still grants: the sending list. */
  async exportCsv(origin: AuditOrigin) {
    const rows = await this.repo.confirmedEmails();
    const ok = new Set(
      await this.filterSendable(
        ConsentChannel.EMAIL,
        rows.map((r) => r.email),
      ),
    );
    const sendable = rows.filter((r) => ok.has(r.email));
    // Personal data leaving the console is always on the record (SECURITY.md §6).
    await this.audit.record(
      {
        action: AuditAction.READ,
        entityType: 'Subscriber',
        summary: `Exported ${sendable.length} newsletter subscribers to CSV`,
      },
      { origin },
    );
    return toCsv(
      ['email', 'language', 'confirmed_at', 'unsubscribe_link'],
      sendable.map((r) => [
        r.email,
        r.locale,
        r.confirmedAt?.toISOString() ?? '',
        this.unsubscribeLink(r.email),
      ]),
    );
  }
}
