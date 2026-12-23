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
import sendResponse from 'src/utils/sendResponse';
import {
  OpenStockTakeDto,
  RecordCountsDto,
  StockTakeListQueryDto,
} from './stock-take.dto';
import { StockTakeService } from './stock-take.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

@Controller('admin/stock-takes')
export class StockTakeController {
  constructor(private readonly takes: StockTakeService) {}

  @Get()
  @UseGuards(AuthGuard, Can('inventory.view'))
  async list(@Query() q: StockTakeListQueryDto, @Res() res: Response) {
    ok(
      res,
      'Stock takes fetched successfully',
      await this.takes.list(q.status),
    );
  }

  @Get(':id')
  @UseGuards(AuthGuard, Can('inventory.view'))
  async one(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Stock take fetched successfully', await this.takes.get(id));
  }

  @Post()
  @UseGuards(AuthGuard, Can('inventory.adjust'))
  async open(
    @Body() dto: OpenStockTakeDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Stock take opened',
      await this.takes.open(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Put(':id/counts')
  @UseGuards(AuthGuard, Can('inventory.adjust'))
  async counts(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordCountsDto,
    @Res() res: Response,
  ) {
    ok(res, 'Counts saved', await this.takes.recordCounts(id, dto));
  }

  @Revalidates('catalogue')
  @Post(':id/commit')
  @UseGuards(AuthGuard, Can('inventory.adjust'))
  async commit(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Stock take committed', await this.takes.commit(id, req.user.id));
  }

  @Post(':id/cancel')
  @UseGuards(AuthGuard, Can('inventory.adjust'))
  async cancel(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Stock take cancelled', await this.takes.cancel(id));
  }
}
