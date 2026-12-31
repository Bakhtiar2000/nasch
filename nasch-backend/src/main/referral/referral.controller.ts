import {
  Controller,
  Get,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import sendResponse from 'src/utils/sendResponse';
import { ReferralService } from './referral.service';

/** The caller's own referral code: the account comes from the token. */
@Controller('users/me/referral')
@UseGuards(AuthGuard)
export class ReferralController {
  constructor(private readonly referrals: ReferralService) {}

  @Get()
  async mine(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Referral fetched',
      data: await this.referrals.mine(req.user.id),
    });
  }

  @Post()
  async join(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Referral code ready',
      data: await this.referrals.join(req.user.id),
    });
  }
}
