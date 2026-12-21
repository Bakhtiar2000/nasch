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
import { AdjustStockDto } from './inventory.dto';
import { InventoryService } from './inventory.service';

const ok = (res: Response, message: string, data: unknown) =>
  sendResponse(res, {
    statusCode: HttpStatus.OK,
    success: true,
    message,
    data,
  });

@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @UseGuards(AuthGuard, Can('inventory.view'))
  async list(@Query('low') low: string | undefined, @Res() res: Response) {
    ok(
      res,
      'Inventory fetched successfully',
      await this.inventory.list(low === 'true'),
    );
  }

  @Get(':variantId/movements')
  @UseGuards(AuthGuard, Can('inventory.view'))
  async movements(
    @Param('variantId', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Stock movements fetched successfully',
      await this.inventory.movements(id),
    );
  }

  @Post(':variantId/adjust')
  @UseGuards(AuthGuard, Can('inventory.adjust'))
  async adjust(
    @Param('variantId', ParseUUIDPipe) id: string,
    @Body() dto: AdjustStockDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Stock adjusted',
      await this.inventory.adjust(id, dto, req.user.id),
    );
  }
}
