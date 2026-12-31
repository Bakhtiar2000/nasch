import { Body, Controller, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import sendResponse from 'src/utils/sendResponse';
import { EventBatchDto, WebVitalBatchDto } from './analytics.dto';
import { AnalyticsService } from './analytics.service';

@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /** Public, anonymous, batched (≤ 20). Browsers send these with a beacon. */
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
