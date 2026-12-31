import {
  Body,
  Controller,
  Get,
  Headers,
  HttpException,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { IDEMPOTENCY_KEY } from 'src/main/order/order.dto';
import sendResponse from 'src/utils/sendResponse';
import { CreateQuoteDto, QuoteOrderDto } from './quote.dto';
import { QuoteService } from './quote.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

@Controller('admin')
export class QuoteController {
  constructor(private readonly quotes: QuoteService) {}

  @Get('leads/:id/quotes')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async forLead(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Quotes fetched', await this.quotes.forLead(id));
  }

  @Post('leads/:id/quotes')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async create(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateQuoteDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Quote made',
      await this.quotes.create(id, dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Get('quotes/:id')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async get(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Quote fetched', await this.quotes.get(id));
  }

  @Post('quotes/:id/withdraw')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async withdraw(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Quote withdrawn', await this.quotes.withdraw(id));
  }

  /** Placing it is an order like any console order: both rights are needed. */
  @Post('quotes/:id/order')
  @UseGuards(AuthGuard, Can('crm.manage', 'orders.manage'))
  async order(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuoteOrderDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!key || !IDEMPOTENCY_KEY.test(key))
      throw new HttpException(
        'An Idempotency-Key header (16–64 letters, digits, - or _) is required',
        HttpStatus.BAD_REQUEST,
      );
    const { order, replayed } = await this.quotes.order(
      id,
      dto,
      key,
      req.user.id,
    );
    ok(
      res,
      replayed ? 'Order already placed' : 'Order placed',
      { id: order.id, orderNumber: order.orderNumber },
      replayed ? HttpStatus.OK : HttpStatus.CREATED,
    );
  }
}
