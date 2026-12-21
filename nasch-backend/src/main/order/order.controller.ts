import {
  Body,
  Controller,
  Get,
  Headers,
  HttpException,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { resolveLocale } from 'src/common/translation';
import { AuthGuard } from 'src/guard/auth.guard';
import { OptionalAuthGuard } from 'src/guard/optional-auth.guard';
import { Can } from 'src/guard/permission.guard';
import { cartToken } from 'src/main/cart/cart.controller';
import sendResponse from 'src/utils/sendResponse';
import {
  CancelOrderDto,
  CheckoutDto,
  ChangeStatusDto,
  IDEMPOTENCY_KEY,
  OrderListQueryDto,
  QuoteDto,
  RecordCashDto,
  TrackQueryDto,
} from './order.dto';
import { OrderService } from './order.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: Parameters<typeof sendResponse>[1]['meta'],
) => sendResponse(res, { statusCode, success: true, message, data, meta });

const actorOf = (req: Request) => ({
  userId: req.user?.id,
  cartToken: cartToken(req),
  locale: resolveLocale(req),
});

@Controller()
export class OrderController {
  constructor(private readonly orders: OrderService) {}

  @Post('checkout/quote')
  @UseGuards(OptionalAuthGuard)
  async quote(
    @Body() dto: QuoteDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Quote calculated', await this.orders.quote(dto, actorOf(req)));
  }

  @Post('orders')
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async place(
    @Body() dto: CheckoutDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!key || !IDEMPOTENCY_KEY.test(key))
      throw new HttpException(
        'An Idempotency-Key header (16–64 letters, digits, - or _) is required',
        HttpStatus.BAD_REQUEST,
      );
    const { order, replayed } = await this.orders.place(dto, key, actorOf(req));
    ok(
      res,
      replayed ? 'Order already placed' : 'Order placed',
      this.orders.customerView(order),
      replayed ? HttpStatus.OK : HttpStatus.CREATED,
    );
  }

  @Get('orders/track')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  async track(@Query() q: TrackQueryDto, @Res() res: Response) {
    ok(
      res,
      'Order fetched successfully',
      await this.orders.track(q.number, q.phone),
    );
  }

  @Get('orders')
  @UseGuards(AuthGuard)
  async mine(@Req() req: Request, @Res() res: Response) {
    ok(res, 'Orders fetched successfully', await this.orders.mine(req.user.id));
  }

  @Get('orders/:orderNumber')
  @UseGuards(AuthGuard)
  async mineOne(
    @Param('orderNumber') orderNumber: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Order fetched successfully',
      await this.orders.getMine(orderNumber, req.user.id),
    );
  }

  @Post('orders/:orderNumber/cancel')
  @UseGuards(AuthGuard)
  async cancel(
    @Param('orderNumber') orderNumber: string,
    @Body() dto: CancelOrderDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Order cancelled',
      await this.orders.cancelMine(orderNumber, req.user.id, dto),
    );
  }

  // ---- console -----------------------------------------------------------

  @Get('admin/orders')
  @UseGuards(AuthGuard, Can('orders.view'))
  async adminList(@Query() q: OrderListQueryDto, @Res() res: Response) {
    const { rows, meta } = await this.orders.adminList(q);
    ok(res, 'Orders fetched successfully', rows, HttpStatus.OK, meta);
  }

  @Get('admin/orders/:id')
  @UseGuards(AuthGuard, Can('orders.view'))
  async adminOne(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Order fetched successfully', await this.orders.adminGet(id));
  }

  @Patch('admin/orders/:id/status')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStatusDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Order updated', await this.orders.changeStatus(id, dto, req.user));
  }

  @Post('admin/orders/:id/cash')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async cash(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordCashDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Cash recorded', await this.orders.recordCash(id, dto, req.user));
  }
}
