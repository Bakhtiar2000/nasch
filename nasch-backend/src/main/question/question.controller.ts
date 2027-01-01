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
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { Revalidates } from 'src/main/revalidation/revalidation';
import sendResponse, { type ResponseMeta } from 'src/utils/sendResponse';
import { bulkMessage } from 'src/utils/bulk';
import {
  AdminQuestionQueryDto,
  AnswerQuestionDto,
  AskQuestionDto,
  BulkQuestionsDto,
  CreateFaqDto,
} from './question.dto';
import { QuestionService } from './question.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: ResponseMeta,
) => sendResponse(res, { statusCode, success: true, message, data, meta });

/** M-57, D-90. Answers live on product pages, so they share the reviews cache tag. */
@Controller()
export class QuestionController {
  constructor(private readonly questions: QuestionService) {}

  @Get('products/:slug/questions')
  async list(@Param('slug') slug: string, @Res() res: Response) {
    ok(
      res,
      'Questions fetched successfully',
      await this.questions.publicList(slug),
    );
  }

  @Get('products/:slug/questions/mine')
  @UseGuards(AuthGuard)
  async mine(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Questions fetched successfully',
      await this.questions.mine(slug, req.user.id),
    );
  }

  @Post('products/:slug/questions')
  @UseGuards(AuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async ask(
    @Param('slug') slug: string,
    @Body() dto: AskQuestionDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Thank you! We will answer soon and let you know.',
      await this.questions.ask(slug, req.user.id, dto),
      HttpStatus.CREATED,
    );
  }

  @Get('admin/questions')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async console(@Query() q: AdminQuestionQueryDto, @Res() res: Response) {
    const { rows, meta } = await this.questions.consoleList(q);
    ok(res, 'Questions fetched successfully', rows, HttpStatus.OK, meta);
  }

  @Revalidates('reviews')
  @Post('admin/questions')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async createFaq(
    @Body() dto: CreateFaqDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Question added',
      await this.questions.createFaq(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Revalidates('reviews')
  @Post('admin/questions/:id/answer')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async answer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnswerQuestionDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Answer saved',
      await this.questions.answer(id, dto.answer, req.user.id),
    );
  }

  /** Several at once; each goes through the one-question rules (D-109). */
  @Revalidates('reviews')
  @Post('admin/questions/bulk-hide')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async bulkHide(@Body() dto: BulkQuestionsDto, @Res() res: Response) {
    const r = await this.questions.bulkHide(dto.ids);
    ok(res, bulkMessage(r, ['question', 'questions'], 'hidden'), r);
  }

  @Revalidates('reviews')
  @Post('admin/questions/:id/hide')
  @UseGuards(AuthGuard, Can('reviews.moderate'))
  async hide(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Question hidden', await this.questions.hide(id));
  }
}
