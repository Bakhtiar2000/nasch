import {
  Body,
  Controller,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import sendResponse from 'src/utils/sendResponse';
import { EventBatchDto, IdentifyDto, WebVitalBatchDto } from './analytics.dto';
import { AnalyticsService } from './analytics.service';

@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /**
   * A signed-in customer's browser names its visitor id, once per sign-in
   * (D-114). Signed in, so the link is the account's own word, never a claim
   * a browser can make about someone else.
   */
  @Post('events/identify')
  @UseGuards(AuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async identify(
    @Body() dto: IdentifyDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Visitor linked',
      data: await this.analytics.identify(req.user, dto.visitorId),
    });
  }

  /** Public, batched (≤ 20). Browsers send these with a beacon. */
  @Post('events')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  async events(
    @Body() dto: EventBatchDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.ACCEPTED,
      success: true,
      message: 'Events accepted',
      data: await this.analytics.ingest(dto, req.get('user-agent')),
    });
  }

  /** Public, anonymous page-speed samples (D-86), sent with a beacon. */
  @Post('vitals')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  async vitals(
    @Body() dto: WebVitalBatchDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.ACCEPTED,
      success: true,
      message: 'Samples accepted',
      data: await this.analytics.ingestVitals(dto, req.get('user-agent')),
    });
  }
}
