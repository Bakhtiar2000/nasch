import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { Revalidates } from 'src/main/revalidation/revalidation';
import sendResponse from 'src/utils/sendResponse';
import { SavePopupDto } from './popup.dto';
import { PopupService } from './popup.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

/** The welcome pop-up (D-75). */
@Revalidates('content')
@Controller()
export class PopupController {
  constructor(private readonly popups: PopupService) {}

  @Get('content/popup')
  async live(@Res() res: Response) {
    ok(res, 'Pop-up fetched', await this.popups.live());
  }

  @Get('admin/popups')
  @UseGuards(AuthGuard, Can('content.manage'))
  async list(@Res() res: Response) {
    ok(res, 'Pop-ups fetched', await this.popups.list());
  }

  @Post('admin/popups')
  @UseGuards(AuthGuard, Can('content.manage'))
  async create(
    @Body() dto: SavePopupDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Pop-up saved',
      await this.popups.create(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Put('admin/popups/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SavePopupDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Pop-up saved', await this.popups.update(id, dto, req.user.id));
  }

  @Delete('admin/popups/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Pop-up deleted', await this.popups.remove(id));
  }
}
