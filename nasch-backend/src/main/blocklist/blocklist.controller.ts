import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse, { type ResponseMeta } from 'src/utils/sendResponse';
import {
  BlockFromOrderDto,
  BlockPhoneDto,
  BlocklistQueryDto,
} from './blocklist.dto';
import { BlocklistService } from './blocklist.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: ResponseMeta,
) => sendResponse(res, { statusCode, success: true, message, data, meta });

/** M-59, D-92. Who may not place a cash order; managed by order staff. */
@Controller()
export class BlocklistController {
  constructor(private readonly blocklist: BlocklistService) {}

  @Get('admin/blocklist')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async list(@Query() q: BlocklistQueryDto, @Res() res: Response) {
    const { rows, meta } = await this.blocklist.list(
      q.searchTerm,
      q.pageNumber,
    );
    ok(res, 'Blocklist fetched successfully', rows, HttpStatus.OK, meta);
  }

  @Post('admin/blocklist')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async blockPhone(
    @Body() dto: BlockPhoneDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Phone blocked',
      await this.blocklist.blockPhone(dto.phone, dto.reason, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Post('admin/orders/:id/block')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async blockFromOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BlockFromOrderDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Blocked for future orders',
      await this.blocklist.blockFromOrder(
        id,
        dto.kinds,
        dto.reason,
        req.user.id,
      ),
      HttpStatus.CREATED,
    );
  }

  @Delete('admin/blocklist/:id')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Unblocked', await this.blocklist.remove(id));
  }
}
