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
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { SaveShippingRateDto } from './shipping.dto';
import { ShippingService } from './shipping.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

@Controller('admin/shipping-rates')
@UseGuards(AuthGuard, Can('shipping.manage'))
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Get()
  async list(@Res() res: Response) {
    ok(res, 'Shipping rates fetched successfully', await this.shipping.list());
  }

  @Post()
  async create(@Body() dto: SaveShippingRateDto, @Res() res: Response) {
    ok(
      res,
      'Shipping rate created',
      await this.shipping.create(dto),
      HttpStatus.CREATED,
    );
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveShippingRateDto,
    @Res() res: Response,
  ) {
    ok(res, 'Shipping rate updated', await this.shipping.update(id, dto));
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    await this.shipping.remove(id);
    ok(res, 'Shipping rate deleted', { id });
  }
}
