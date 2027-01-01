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
  AdjustStockDto,
  BatchListQueryDto,
  InventoryListQueryDto,
  WriteOffDto,
} from './inventory.dto';
import { InventoryService } from './inventory.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (res: Response, message: string, data: unknown) =>
  sendResponse(res, {
    statusCode: HttpStatus.OK,
    success: true,
    message,
    data,
  });

@Revalidates('catalogue')
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @UseGuards(AuthGuard, Can('inventory.view'))
  async list(@Query() query: InventoryListQueryDto, @Res() res: Response) {
    ok(res, 'Inventory fetched successfully', await this.inventory.list(query));
  }

  @Get('batches')
  @UseGuards(AuthGuard, Can('inventory.view'))
  async batches(@Query() q: BatchListQueryDto, @Res() res: Response) {
    ok(res, 'Lots fetched successfully', await this.inventory.batches(q));
  }

  @Post('batches/:id/write-off')
  @UseGuards(AuthGuard, Can('inventory.adjust'))
  async writeOff(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WriteOffDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Lot written off',
      await this.inventory.writeOff(id, dto, req.user.id),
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
