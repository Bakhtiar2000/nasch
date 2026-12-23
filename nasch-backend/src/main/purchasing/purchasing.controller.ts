import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
  PurchaseListQueryDto,
  ReceivePurchaseDto,
  SupplierDto,
  SupplierListQueryDto,
} from './purchasing.dto';
import { PurchasingService } from './purchasing.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: ResponseMeta,
) => sendResponse(res, { statusCode, success: true, message, data, meta });

/**
 * Suppliers are inventory data; purchases carry what the shop paid, so they
 * also need `products.costs` (D-37).
 */
@Controller('admin')
export class PurchasingController {
  constructor(private readonly purchasing: PurchasingService) {}

  @Get('suppliers')
  @UseGuards(AuthGuard, Can('inventory.view'))
  async suppliers(@Query() q: SupplierListQueryDto, @Res() res: Response) {
    ok(
      res,
      'Suppliers fetched successfully',
      await this.purchasing.suppliers(q.activeOnly),
    );
  }

  @Post('suppliers')
  @UseGuards(AuthGuard, Can('inventory.manage'))
  async createSupplier(@Body() dto: SupplierDto, @Res() res: Response) {
    ok(
      res,
      'Supplier added',
      await this.purchasing.createSupplier(dto),
      HttpStatus.CREATED,
    );
  }

  @Put('suppliers/:id')
  @UseGuards(AuthGuard, Can('inventory.manage'))
  async updateSupplier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SupplierDto,
    @Res() res: Response,
  ) {
    ok(res, 'Supplier saved', await this.purchasing.updateSupplier(id, dto));
  }

  @Get('purchases')
  @UseGuards(AuthGuard, Can('inventory.manage', 'products.costs'))
  async list(@Query() q: PurchaseListQueryDto, @Res() res: Response) {
    const { rows, meta } = await this.purchasing.list(q);
    ok(res, 'Purchases fetched successfully', rows, HttpStatus.OK, meta);
  }

  @Get('purchases/:id')
  @UseGuards(AuthGuard, Can('inventory.manage', 'products.costs'))
  async one(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Purchase fetched successfully', await this.purchasing.get(id));
  }

  @Revalidates('catalogue')
  @Post('purchases')
  @UseGuards(AuthGuard, Can('inventory.manage', 'products.costs'))
  async receive(
    @Body() dto: ReceivePurchaseDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Purchase received',
      await this.purchasing.receive(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }
}
