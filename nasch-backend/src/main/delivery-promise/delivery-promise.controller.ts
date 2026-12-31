import { Controller, Get, HttpStatus, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import sendResponse from 'src/utils/sendResponse';
import { DeliveryPromiseQueryDto } from './delivery-promise.dto';
import { DeliveryPromiseService } from './delivery-promise.service';

/** Public: what the product page says about delivery. Changes with the clock, so never cached. */
@Controller('products')
export class DeliveryPromiseController {
  constructor(private readonly promises: DeliveryPromiseService) {}

  @Get(':slug/delivery')
  async forProduct(
    @Param('slug') slug: string,
    @Query() q: DeliveryPromiseQueryDto,
    @Res() res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Delivery promise fetched',
      data: await this.promises.forProduct(slug, q.variantId),
    });
  }
}
