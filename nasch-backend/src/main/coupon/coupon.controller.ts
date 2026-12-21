import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { SaveCouponDto } from './coupon.dto';
import { CouponService } from './coupon.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

@Controller('admin/coupons')
@UseGuards(AuthGuard, Can('marketing.manage'))
export class CouponController {
  constructor(private readonly coupons: CouponService) {}

  @Get()
  async list(@Res() res: Response) {
    ok(res, 'Coupons fetched successfully', await this.coupons.adminList());
  }

  @Post()
  async create(@Body() dto: SaveCouponDto, @Res() res: Response) {
    ok(
      res,
      'Coupon created',
      await this.coupons.create(dto),
      HttpStatus.CREATED,
    );
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCouponDto,
    @Res() res: Response,
  ) {
    ok(res, 'Coupon updated', await this.coupons.update(id, dto));
  }
}
