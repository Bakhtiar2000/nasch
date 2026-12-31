import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import sendResponse from 'src/utils/sendResponse';
import { BotCheckService } from './bot-check.service';

@Controller('bot-check')
export class BotCheckController {
  constructor(private readonly botCheck: BotCheckService) {}

  /** Public: the Turnstile site key, or null while the check is off (D-93). */
  @Get()
  async config(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Bot check fetched successfully',
      data: { siteKey: await this.botCheck.siteKey() },
    });
  }
}
