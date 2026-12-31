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
import { Revalidates } from 'src/main/revalidation/revalidation';
import sendResponse from 'src/utils/sendResponse';
import { SaveShippingRateDto } from './shipping.dto';
import { ShippingService } from './shipping.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

/** Public: the general delivery fee, for product structured data and feeds. */
@Controller('shipping')
export class PublicShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Get('summary')
  async summary(@Res() res: Response) {
    ok(
      res,
      'Delivery summary fetched successfully',
      await this.shipping.summary(),
    );
  }
}

@Controller('admin/shipping-rates')
@UseGuards(AuthGuard, Can('shipping.manage'))
// The storefront reads the delivery summary under the settings tag.
@Revalidates('settings')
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
