import {
  Body,
  Controller,
  Get,
  HttpCode,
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
import { GuestJourneyDto } from './journey.dto';
import { JourneyService } from './journey.service';

/** What Coco knows when he greets someone on the home page (D-117). */
@Controller('journey')
export class JourneyController {
  constructor(private readonly journey: JourneyService) {}

  /** The signed-in account's own facts: the account comes from the token. */
  @Get('me')
  @UseGuards(AuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  async me(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Journey fetched successfully',
      data: await this.journey.forAccount(req.user.id),
    });
  }

  /**
   * A guest browser's own order, by the random visitor id only that browser
   * holds (POST, so it never sits in a URL or an access log).
   */
  @Post('guest')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  async guest(@Body() dto: GuestJourneyDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Journey fetched successfully',
      data: await this.journey.forGuest(dto.visitorId),
    });
  }
}
