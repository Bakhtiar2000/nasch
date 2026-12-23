import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Patch,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { UpdateSettingsDto } from './setting.dto';
import { SettingService } from './setting.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

@Revalidates('settings')
@Controller('settings')
export class SettingController {
  constructor(private readonly settings: SettingService) {}

  /** Anonymous: only keys marked public. */
  @Get('public')
  async getPublic(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Settings fetched successfully',
      data: await this.settings.publicView(),
    });
  }

  @Get()
  @UseGuards(AuthGuard, Can('settings.manage'))
  async getAll(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Settings fetched successfully',
      data: await this.settings.adminView(),
    });
  }

  @Patch()
  @UseGuards(AuthGuard, Can('settings.manage'))
  async update(
    @Body() dto: UpdateSettingsDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Settings saved',
      data: await this.settings.update(dto.values, req.user.id),
    });
  }
}
