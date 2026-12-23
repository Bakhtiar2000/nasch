import { Injectable } from '@nestjs/common';
import {
  ConsentChannel,
  ConsentSource,
  ConsentStatus,
  Prisma,
  SubscriberStatus,
  type Locale,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ConsentRepository {
  constructor(private readonly prisma: PrismaService) {}

  latest(channel: ConsentChannel, subject: string) {
    return this.prisma.marketingConsent.findFirst({
      where: { channel, subject },
      orderBy: { seq: 'desc' },
      select: { status: true, source: true, createdAt: true },
    });
  }

  /** Latest status for many subjects in one query (for sending lists). */
  async latestMany(channel: ConsentChannel, subjects: string[]) {
    if (!subjects.length) return new Map<string, ConsentStatus>();
    const rows = await this.prisma.$queryRaw<
      { subject: string; status: ConsentStatus }[]
    >`
      SELECT DISTINCT ON ("subject") "subject", "status"
      FROM "marketing_consents"
      WHERE "channel" = ${channel}::"ConsentChannel"
        AND "subject" IN (${Prisma.join(subjects)})
      ORDER BY "subject", "seq" DESC`;
    return new Map(rows.map((r) => [r.subject, r.status]));
  }

  append(data: {
    channel: ConsentChannel;
    subject: string;
    status: ConsentStatus;
    source: ConsentSource;
    userId?: string | null;
  }) {
    return this.prisma.marketingConsent.create({ data });
  }

  subscriber(email: string) {
    return this.prisma.newsletterSubscriber.findUnique({ where: { email } });
  }

  subscriberByToken(hash: string) {
    return this.prisma.newsletterSubscriber.findUnique({
      where: { confirmTokenHash: hash },
    });
  }

  /** A new or retried sign-up: pending, with a fresh token. */
  pending(email: string, locale: Locale, hash: string, expires: Date) {
    return this.prisma.newsletterSubscriber.upsert({
      where: { email },
      create: {
        email,
        locale,
        confirmTokenHash: hash,
        tokenExpiresAt: expires,
      },
      update: {
        locale,
        status: SubscriberStatus.PENDING,
        confirmTokenHash: hash,
        tokenExpiresAt: expires,
      },
    });
  }

  /** Confirm and record the grant together; compare-and-set on the token. */
  confirm(id: string, hash: string, email: string, at: Date) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.newsletterSubscriber.updateMany({
        where: {
          id,
          confirmTokenHash: hash,
          status: SubscriberStatus.PENDING,
        },
        data: {
          status: SubscriberStatus.CONFIRMED,
          confirmTokenHash: null,
          tokenExpiresAt: null,
          confirmedAt: at,
          unsubscribedAt: null,
        },
      });
      if (r.count !== 1) return false;
      await tx.marketingConsent.create({
        data: {
          channel: ConsentChannel.EMAIL,
          subject: email,
          status: ConsentStatus.GRANTED,
          source: ConsentSource.NEWSLETTER_FORM,
        },
      });
      return true;
    });
  }

  /** Withdraw and mark the subscriber in one transaction. */
  unsubscribe(email: string, source: ConsentSource, userId: string | null) {
    return this.prisma.$transaction(async (tx) => {
      await tx.newsletterSubscriber.updateMany({
        where: { email },
        data: {
          status: SubscriberStatus.UNSUBSCRIBED,
          confirmTokenHash: null,
          tokenExpiresAt: null,
          unsubscribedAt: new Date(),
        },
      });
      await tx.marketingConsent.create({
        data: {
          channel: ConsentChannel.EMAIL,
          subject: email,
          status: ConsentStatus.WITHDRAWN,
          source,
          userId,
        },
      });
    });
  }

  user(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
      },
    });
  }

  async subscribers(
    status: SubscriberStatus | undefined,
    skip: number,
    take: number,
  ) {
    const where: Prisma.NewsletterSubscriberWhereInput = status
      ? { status }
      : {};
    const [rows, total, counts] = await this.prisma.$transaction([
      this.prisma.newsletterSubscriber.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          email: true,
          locale: true,
          status: true,
          confirmedAt: true,
          unsubscribedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.newsletterSubscriber.count({ where }),
      this.prisma.newsletterSubscriber.groupBy({
        by: ['status'],
        orderBy: { status: 'asc' },
        _count: { _all: true },
      }),
    ]);
    return { rows, total, counts };
  }

  confirmedEmails() {
    return this.prisma.newsletterSubscriber.findMany({
      where: { status: SubscriberStatus.CONFIRMED },
      orderBy: { confirmedAt: 'asc' },
      select: { email: true, locale: true, confirmedAt: true },
    });
  }
}
