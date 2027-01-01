import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { resolveLocale } from 'src/common/translation';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse, { type ResponseMeta } from 'src/utils/sendResponse';
import { bulkMessage } from 'src/utils/bulk';
import {
  AdminReviewQueryDto,
  BulkModerateReviewDto,
  CreateReviewDto,
  ModerateReviewDto,
  ReviewPageQueryDto,
} from './review.dto';
import { ReviewService } from './review.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: ResponseMeta,
) => sendResponse(res, { statusCode, success: true, message, data, meta });

@Controller()
export class ReviewController {
  constructor(private readonly reviews: ReviewService) {}

  /** Public: approved reviews and the star summary. */
  @Get('products/:slug/reviews')
  async list(
    @Param('slug') slug: string,
    @Query() q: ReviewPageQueryDto,
    @Res() res: Response,
  ) {
    const out = await this.reviews.publicList(slug, q.pageNumber);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Reviews fetched successfully',
      data: { reviews: out.data, summary: out.summary },
      meta: out.meta,
    });
  }

  @Get('products/:slug/reviews/mine')
  @UseGuards(AuthGuard)
  async mine(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Review fetched successfully',
      await this.reviews.mine(slug, req.user.id),
    );
  }

  @Post('products/:slug/reviews')
  @UseGuards(AuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async create(
    @Param('slug') slug: string,
    @Body() dto: CreateReviewDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Thank you! Your review will appear once it is checked.',
      await this.reviews.create(slug, req.user.id, dto, resolveLocale(req)),
      HttpStatus.CREATED,
    );
  }

  @Get('admin/reviews')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async console(@Query() q: AdminReviewQueryDto, @Res() res: Response) {
    const { rows, meta } = await this.reviews.consoleList(q);
    ok(res, 'Reviews fetched successfully', rows, HttpStatus.OK, meta);
  }

  /** Several at once; each goes through the one-review rules (D-109). */
  @Revalidates('reviews', 'catalogue')
  @Post('admin/reviews/bulk-moderate')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async bulkModerate(
    @Body() dto: BulkModerateReviewDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const r = await this.reviews.bulkModerate(dto, req.user.id);
    ok(
      res,
      bulkMessage(
        r,
        ['review', 'reviews'],
        dto.status === 'APPROVED' ? 'published' : 'rejected',
      ),
      r,
    );
  }

  @Revalidates('reviews', 'catalogue')
  @Post('admin/reviews/:id/moderate')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async moderate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerateReviewDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      dto.status === 'APPROVED' ? 'Review published' : 'Review rejected',
      await this.reviews.moderate(id, dto, req.user.id),
    );
  }
}
