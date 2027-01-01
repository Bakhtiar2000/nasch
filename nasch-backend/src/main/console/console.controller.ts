import {
  Controller,
  Get,
  HttpStatus,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { ConsoleOnly } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { ConsoleService } from './console.service';

@Controller('admin/console')
export class ConsoleController {
  constructor(private readonly service: ConsoleService) {}

  /**
   * What is waiting, counted only for the pages the caller may open (D-109).
   * Any console user may ask; each part is gated by its own permission.
   */
  @Get('summary')
  @UseGuards(AuthGuard, ConsoleOnly())
  async summary(@Req() req: Request, @Res() res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Summary fetched successfully',
      data: await this.service.summary(req.user.permissions),
    });
  }
}
