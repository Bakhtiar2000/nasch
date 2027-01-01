import {
  Body,
  Controller,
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
import sendResponse from 'src/utils/sendResponse';
import {
  ApproveReturnDto,
  CompleteReturnDto,
  OpenReturnDto,
  ReceiveReturnDto,
  RejectReturnDto,
  ReturnListQueryDto,
} from './returns.dto';
import { ReturnsService } from './returns.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

@Controller()
export class ReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  @Post('orders/:orderNumber/returns')
  @UseGuards(AuthGuard)
  async open(
    @Param('orderNumber') n: string,
    @Body() dto: OpenReturnDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'We have your return request and will be in touch.',
      await this.returns.openByCustomer(n, req.user.id, dto),
      HttpStatus.CREATED,
    );
  }

  @Get('orders/:orderNumber/returns')
  @UseGuards(AuthGuard)
  async mine(
    @Param('orderNumber') n: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Returns fetched successfully',
      await this.returns.mine(n, req.user.id),
    );
  }

  @Get('admin/returns')
  @UseGuards(AuthGuard, Can('returns.manage'))
  async list(@Query() q: ReturnListQueryDto, @Res() res: Response) {
    ok(res, 'Returns fetched successfully', await this.returns.list(q.status));
  }

  @Get('admin/returns/:id')
  @UseGuards(AuthGuard, Can('returns.manage'))
  async one(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Return fetched successfully', await this.returns.get(id));
  }

  @Post('admin/orders/:id/returns')
  @UseGuards(AuthGuard, Can('returns.manage'))
  async openStaff(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OpenReturnDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Return opened. Continue it under Returns.',
      await this.returns.openByStaff(id, dto, req.user),
      HttpStatus.CREATED,
    );
  }

  @Post('admin/returns/:id/approve')
  @UseGuards(AuthGuard, Can('returns.manage'))
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveReturnDto,
    @Res() res: Response,
  ) {
    ok(res, 'Return approved', await this.returns.approve(id, dto));
  }

  @Post('admin/returns/:id/reject')
  @UseGuards(AuthGuard, Can('returns.manage'))
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectReturnDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Return rejected', await this.returns.reject(id, dto, req.user));
  }

  @Revalidates('catalogue')
  @Post('admin/returns/:id/receive')
  @UseGuards(AuthGuard, Can('returns.manage'))
  async receive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceiveReturnDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Return received', await this.returns.receive(id, dto, req.user));
  }

  @Post('admin/returns/:id/complete')
  @UseGuards(AuthGuard, Can('returns.manage'))
  async complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteReturnDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Return completed', await this.returns.complete(id, dto, req.user));
  }
}
