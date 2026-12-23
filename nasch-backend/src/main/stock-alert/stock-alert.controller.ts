import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import sendResponse from 'src/utils/sendResponse';
import { StockAlertService } from './stock-alert.service';

const ok = (res: Response, message: string, data: unknown) =>
  sendResponse(res, {
    statusCode: HttpStatus.OK,
    success: true,
    message,
    data,
  });

/** A signed-in customer's "tell me when it is back" requests (variant ids). */
@Controller('stock-alerts')
@UseGuards(AuthGuard)
export class StockAlertController {
  constructor(private readonly alerts: StockAlertService) {}

  @Get()
  async mine(@Req() req: Request, @Res() res: Response) {
    ok(
      res,
      'Alerts fetched successfully',
      await this.alerts.waiting(req.user.id),
    );
  }

  @Put(':variantId')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  async subscribe(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'We will let you know when it is back',
      await this.alerts.subscribe(req.user.id, variantId),
    );
  }

  @Delete(':variantId')
  async unsubscribe(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Alert removed',
      await this.alerts.unsubscribe(req.user.id, variantId),
    );
  }
}
