import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { resolveLocale } from 'src/common/translation';
import { AuthGuard } from 'src/guard/auth.guard';
import { BotCheckGuard } from 'src/main/bot-check/bot-check.guard';
import { Can } from 'src/guard/permission.guard';
import { requestOrigin } from 'src/main/audit/audit.interceptor';
import sendResponse, { type ResponseMeta } from 'src/utils/sendResponse';
import {
  ConfirmDto,
  MarketingPreferencesDto,
  SubscribeDto,
  SubscriberQueryDto,
  UnsubscribeDto,
} from './consent.dto';
import { ConsentService } from './consent.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: ResponseMeta,
) => sendResponse(res, { statusCode, success: true, message, data, meta });

@Controller()
export class ConsentController {
  constructor(private readonly consent: ConsentService) {}

  /** Public: always the same answer, so nobody can learn who subscribed. */
  @Post('newsletter/subscribe')
  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  @UseGuards(BotCheckGuard)
  async subscribe(
    @Body() dto: SubscribeDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Check your inbox to confirm.',
      await this.consent.subscribe(dto.email, resolveLocale(req), dto.website),
    );
  }

  /** Public: a POST, so a mail scanner opening the link confirms nothing. */
  @Post('newsletter/confirm')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async confirm(@Body() dto: ConfirmDto, @Res() res: Response) {
    ok(res, 'You are subscribed.', await this.consent.confirm(dto.token));
  }

  @Post('newsletter/unsubscribe')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async unsubscribe(@Body() dto: UnsubscribeDto, @Res() res: Response) {
    ok(
      res,
      'You will not get promotional emails from us.',
      await this.consent.unsubscribe(dto.email, dto.token),
    );
  }

  @Get('users/me/marketing')
  @UseGuards(AuthGuard)
  async preferences(@Req() req: Request, @Res() res: Response) {
    ok(res, 'Preferences fetched', await this.consent.preferences(req.user.id));
  }

  @Put('users/me/marketing')
  @UseGuards(AuthGuard)
  async setPreferences(
    @Body() dto: MarketingPreferencesDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Preferences saved',
      await this.consent.setPreferences(req.user.id, dto),
    );
  }

  @Get('admin/newsletter')
  @UseGuards(AuthGuard, Can('marketing.manage'))
  async subscribers(@Query() q: SubscriberQueryDto, @Res() res: Response) {
    const { rows, counts, meta } = await this.consent.subscribers(q);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Subscribers fetched successfully',
      data: { rows, counts },
      meta,
    });
  }

  /** The sending list: personal data, so it needs export rights too. */
  @Get('admin/newsletter/export')
  @UseGuards(AuthGuard, Can('marketing.manage', 'customers.export'))
  async export(@Req() req: Request, @Res() res: Response) {
    const csv = await this.consent.exportCsv(requestOrigin(req));
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader(
        'Content-Disposition',
        'attachment; filename="nasch-newsletter.csv"',
      )
      .setHeader('Cache-Control', 'no-store')
      .send(csv);
  }
}
