import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QUESTION_ANSWERED } from 'src/main/notification/notification-templates';
import { NotificationService } from 'src/main/notification/notification.service';
import { publicName } from 'src/main/review/review-rules';
import { firstName, productUrl } from 'src/main/stock-alert/stock-alert-rules';
import {
  MAX_OPEN_QUESTIONS,
  PUBLIC_LIMIT,
  canMove,
  publicOrder,
} from './question-rules';
import type {
  AdminQuestionQueryDto,
  AskQuestionDto,
  CreateFaqDto,
} from './question.dto';
import { QuestionRepository } from './question.repository';
import { eachId } from 'src/utils/bulk';

const PAGE = 20;
const enName = (p: {
  slug: string;
  translations: { locale: string; name: string }[];
}) => p.translations.find((t) => t.locale === 'en')?.name ?? p.slug;

const moved = () =>
  new HttpException(
    'The question changed while you were looking. Reload and try again.',
    HttpStatus.CONFLICT,
  );

/**
 * Product questions and answers (M-57, D-90). Customers ask, signed in;
 * staff answer (the answer shows on the product page and the customer is
 * told) or hide. A customer's words are never edited.
 */
@Injectable()
export class QuestionService {
  constructor(
    private readonly repo: QuestionRepository,
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
  ) {}

  private async product(slug: string) {
    const p = await this.repo.publicProduct(slug);
    if (!p) throw new HttpException('Product not found', HttpStatus.NOT_FOUND);
    return p;
  }

  /** Answered entries: staff-written first, then customers' (first name and initial). */
  async publicList(slug: string) {
    const p = await this.product(slug);
    const rows = publicOrder(await this.repo.answered(p.id, PUBLIC_LIMIT));
    return rows.map((r) => ({
      id: r.id,
      question: r.question,
      answer: r.answer,
      askedBy: r.user ? publicName(r.user.fullName) : null,
      answeredAt: r.answeredAt,
    }));
  }

  async ask(slug: string, userId: string, dto: AskQuestionDto) {
    const p = await this.product(slug);
    if ((await this.repo.openCount(userId)) >= MAX_OPEN_QUESTIONS)
      throw new HttpException(
        `You have ${MAX_OPEN_QUESTIONS} questions waiting for an answer. We will reply to those first.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    return this.repo.ask(p.id, userId, dto.question);
  }

  async mine(slug: string, userId: string) {
    const p = await this.product(slug);
    return this.repo.mineWaiting(p.id, userId);
  }

  async createFaq(dto: CreateFaqDto, actorId: string) {
    if (!(await this.repo.productExists(dto.productId)))
      throw new HttpException('Product not found', HttpStatus.NOT_FOUND);
    return this.repo.createFaq({
      productId: dto.productId,
      createdBy: actorId,
      question: dto.question,
      answer: dto.answer,
    });
  }

  async consoleList(q: AdminQuestionQueryDto) {
    const page = q.pageNumber ?? 1;
    const { rows, total } = await this.repo.forConsole(
      { status: q.status, productId: q.productId },
      (page - 1) * PAGE,
      PAGE,
    );
    return {
      rows: rows.map(({ user, product, ...r }) => ({
        id: r.id,
        question: r.question,
        answer: r.answer,
        status: r.status,
        // Staff see the asker's name; null marks an entry staff wrote.
        askedBy: user?.fullName ?? null,
        createdAt: r.createdAt,
        answeredAt: r.answeredAt,
        updatedAt: r.updatedAt,
        product: { id: product.id, slug: product.slug, name: enName(product) },
      })),
      meta: {
        pageNumber: page,
        pageSize: PAGE,
        totalPages: Math.ceil(total / PAGE),
        totalCount: total,
      },
    };
  }

  private async load(id: string) {
    const q = await this.repo.byId(id);
    if (!q) throw new HttpException('Question not found', HttpStatus.NOT_FOUND);
    return q;
  }

  /**
   * Answer (or re-answer) a question; it shows on the product page. The
   * customer who asked is told the first time only.
   */
  async answer(id: string, answer: string, actorId: string) {
    const q = await this.load(id);
    if (!canMove(q.status, 'ANSWERED'))
      throw new HttpException(
        'This question cannot be answered',
        HttpStatus.CONFLICT,
      );
    const first = q.answeredAt === null;
    const ok = await this.repo.move({
      id,
      from: q.status,
      seen: q.updatedAt,
      data: {
        status: 'ANSWERED',
        answer,
        answeredBy: actorId,
        ...(first ? { answeredAt: new Date() } : {}),
      },
    });
    if (!ok) throw moved();
    if (first && q.user) {
      const channel = q.user.phone ? 'SMS' : q.user.email ? 'EMAIL' : null;
      if (channel) {
        const base =
          this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
        await this.notifications.notify({
          key: `question:${id}:answered`,
          channel,
          to: channel === 'SMS' ? q.user.phone! : q.user.email!,
          template: QUESTION_ANSWERED,
          locale: q.user.locale,
          data: {
            name: firstName(q.user.fullName),
            product: enName(q.product),
            link: `${productUrl(base, q.product.slug)}#questions`,
          },
        });
      }
    }
    return { id, status: 'ANSWERED' as const };
  }

  async hide(id: string) {
    const q = await this.load(id);
    if (!canMove(q.status, 'HIDDEN'))
      throw new HttpException(
        'This question is already hidden',
        HttpStatus.CONFLICT,
      );
    const ok = await this.repo.move({
      id,
      from: q.status,
      seen: q.updatedAt,
      data: { status: 'HIDDEN' },
    });
    if (!ok) throw moved();
    return { id, status: 'HIDDEN' as const };
  }

  /** Several questions hidden, each through `hide`. */
  bulkHide(ids: readonly string[]) {
    return eachId(ids, (id) => this.hide(id));
  }
}
