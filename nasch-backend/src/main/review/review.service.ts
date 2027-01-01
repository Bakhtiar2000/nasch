import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction, type Locale } from 'src/generated/prisma';
import { AuditService } from 'src/main/audit/audit.service';
import {
  RECEIVED_STATUSES,
  canModerate,
  distribution,
  publicName,
} from './review-rules';
import {
  AdminReviewQueryDto,
  BulkModerateReviewDto,
  CreateReviewDto,
  ModerateReviewDto,
} from './review.dto';
import { eachId } from 'src/utils/bulk';
import { ReviewExists, ReviewRepository } from './review.repository';

const PAGE = 10;
const meta = (page: number, size: number, total: number) => ({
  pageNumber: page,
  pageSize: size,
  totalPages: Math.ceil(total / size),
  totalCount: total,
});

@Injectable()
export class ReviewService {
  constructor(
    private readonly repo: ReviewRepository,
    private readonly audit: AuditService,
  ) {}

  private async product(slug: string) {
    const p = await this.repo.publicProduct(slug);
    if (!p) throw new HttpException('Product not found', HttpStatus.NOT_FOUND);
    return p;
  }

  /**
   * A signed-in customer reviews a product once. It waits for moderation;
   * it is "verified" only if they received the product in an order.
   */
  async create(
    slug: string,
    userId: string,
    dto: CreateReviewDto,
    locale: Locale,
  ) {
    const p = await this.product(slug);
    const order = await this.repo.receivedOrder(
      userId,
      p.id,
      RECEIVED_STATUSES,
    );
    try {
      const r = await this.repo.create({
        productId: p.id,
        userId,
        orderId: order?.id ?? null,
        rating: dto.rating,
        title: dto.title?.length ? dto.title : null,
        body: dto.body,
        locale,
      });
      return this.ownView(r);
    } catch (e) {
      if (e instanceof ReviewExists)
        throw new HttpException(
          'You have already reviewed this product',
          HttpStatus.CONFLICT,
        );
      throw e;
    }
  }

  private ownView(r: {
    id: string;
    rating: number;
    title: string | null;
    body: string;
    status: string;
    decisionNote: string | null;
    orderId: string | null;
    createdAt: Date;
  }) {
    return {
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      status: r.status,
      // Only a rejection's reason is shown to its author.
      decisionNote: r.status === 'REJECTED' ? r.decisionNote : null,
      verified: !!r.orderId,
      createdAt: r.createdAt,
    };
  }

  async mine(slug: string, userId: string) {
    const p = await this.product(slug);
    const r = await this.repo.mine(userId, p.id);
    return r ? this.ownView(r) : null;
  }

  /** Approved reviews, newest first, with the star summary. Names are shortened. */
  async publicList(slug: string, pageNumber = 1) {
    const p = await this.product(slug);
    const { rows, total, groups } = await this.repo.approved(
      p.id,
      (pageNumber - 1) * PAGE,
      PAGE,
    );
    return {
      data: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        locale: r.locale,
        author: publicName(r.user.fullName),
        verified: !!r.orderId,
        createdAt: r.createdAt,
      })),
      meta: meta(pageNumber, PAGE, total),
      summary: {
        average: p.ratingAverage?.toFixed(2) ?? null,
        count: p.ratingCount,
        distribution: distribution(groups),
      },
    };
  }

  async consoleList(q: AdminReviewQueryDto) {
    const page = q.pageNumber ?? 1;
    const size = 20;
    const { rows, total } = await this.repo.forConsole(
      q.status,
      (page - 1) * size,
      size,
    );
    return {
      rows: rows.map(({ user, product, ...r }) => ({
        ...r,
        verified: !!r.orderId,
        author: user.fullName,
        product: {
          slug: product.slug,
          name:
            product.translations.find((t) => t.locale === 'en')?.name ??
            product.slug,
        },
      })),
      meta: meta(page, size, total),
    };
  }

  async moderate(id: string, dto: ModerateReviewDto, actorId: string) {
    const r = await this.repo.byId(id);
    if (!r) throw new HttpException('Review not found', HttpStatus.NOT_FOUND);
    if (!canModerate(r.status, dto.status))
      throw new HttpException(
        `A review that is ${r.status.toLowerCase()} cannot become ${dto.status.toLowerCase()}`,
        HttpStatus.CONFLICT,
      );
    const note = dto.note?.length ? dto.note : null;
    if (dto.status === 'REJECTED' && (!note || note.length < 3))
      throw new HttpException(
        'Say why it is not published',
        HttpStatus.BAD_REQUEST,
      );
    const done = await this.repo.moderate({
      id,
      productId: r.productId,
      from: r.status,
      to: dto.status,
      actorId,
      note,
    });
    if (!done)
      throw new HttpException(
        'The review changed while you were looking. Reload and try again.',
        HttpStatus.CONFLICT,
      );
    await this.audit.record({
      entityType: 'Review',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Review ${r.status.toLowerCase()} → ${dto.status.toLowerCase()}`,
      oldValues: { status: r.status },
      newValues: { status: dto.status },
    });
    return { id, status: dto.status };
  }

  /** Several reviews, each through `moderate` (same rules, audit and notes). */
  bulkModerate(dto: BulkModerateReviewDto, actorId: string) {
    return eachId(dto.ids, (id) =>
      this.moderate(id, { status: dto.status, note: dto.note }, actorId),
    );
  }
}
