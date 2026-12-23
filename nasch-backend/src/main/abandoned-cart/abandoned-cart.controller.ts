import {
  Controller,
  Get,
  HttpStatus,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { AbandonedCartQueryDto } from './abandoned-cart.dto';
import { AbandonedCartService } from './abandoned-cart.service';

@Controller('admin/abandoned-carts')
export class AbandonedCartController {
  constructor(private readonly carts: AbandonedCartService) {}

  @Get()
  @UseGuards(AuthGuard, Can('crm.manage'))
  async report(@Query() q: AbandonedCartQueryDto, @Res() res: Response) {
    const { meta, ...data } = await this.carts.report(q.pageNumber ?? 1);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Abandoned baskets fetched successfully',
      data,
      meta,
    });
  }
}
