import {
  Body,
  Controller,
  Delete,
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
import { requestOrigin } from 'src/main/audit/audit.interceptor';
import { cartToken } from 'src/main/cart/cart.controller';
import sendResponse from 'src/utils/sendResponse';
import { bulkMessage } from 'src/utils/bulk';
import {
  BulkStatusDto,
  CancelOrderDto,
  CheckoutDto,
  ChangeStatusDto,
  IDEMPOTENCY_KEY,
  OrderExportQueryDto,
  OrderListQueryDto,
  HoldOrderDto,
  OrderNoteDto,
  ReleaseHoldDto,
  QuoteDto,
  StaffOrderDto,
  RecordCashDto,
  SaveQueueDto,
  TrackQueryDto,
} from './order.dto';
import { BOT_CHECK_HEADER } from 'src/main/bot-check/bot-check';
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
  ip: req.ip ?? null,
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
    @Headers(BOT_CHECK_HEADER) botToken: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!key || !IDEMPOTENCY_KEY.test(key))
      throw new HttpException(
        'An Idempotency-Key header (16–64 letters, digits, - or _) is required',
        HttpStatus.BAD_REQUEST,
      );
    const { order, replayed } = await this.orders.place(
      dto,
      key,
      actorOf(req),
      botToken,
    );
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
      await this.orders.track(q.number, { phone: q.phone, token: q.t }),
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

  // ---- saved queues (D-59) ----------------------------------------------

  @Get('admin/order-queues')
  @UseGuards(AuthGuard, Can('orders.view'))
  async queues(@Res() res: Response) {
    ok(res, 'Queues fetched', await this.orders.queues());
  }

  @Post('admin/order-queues')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async createQueue(
    @Body() dto: SaveQueueDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Queue saved',
      await this.orders.createQueue(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Delete('admin/order-queues/:id')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async deleteQueue(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    ok(res, 'Queue deleted', await this.orders.deleteQueue(id));
  }

  /**
   * A spreadsheet of orders. The one route that answers with a file instead
   * of the JSON envelope (D-33); errors still go through the global filter.
   */
  @Get('admin/orders/export')
  // Names, phones and addresses leave the console in bulk: the same right the
  // customer export needs, not just seeing orders (SECURITY_REVIEW 2026-12-29).
  @UseGuards(AuthGuard, Can('orders.view', 'customers.export'))
  async export(
    @Query() q: OrderExportQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { filename, csv, count } = await this.orders.exportCsv(
      q,
      requestOrigin(req),
    );
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader('Content-Disposition', `attachment; filename="${filename}"`)
      .setHeader('Cache-Control', 'no-store')
      .setHeader('X-Row-Count', String(count))
      .send(csv);
  }

  /** An order staff take by phone or chat (M-66, D-97). */
  @Post('admin/orders')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async enter(
    @Body() dto: StaffOrderDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!key || !IDEMPOTENCY_KEY.test(key))
      throw new HttpException(
        'An Idempotency-Key header (16–64 letters, digits, - or _) is required',
        HttpStatus.BAD_REQUEST,
      );
    const { order, replayed } = await this.orders.placeByStaff(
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

  @Post('admin/orders/bulk-status')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async bulk(
    @Body() dto: BulkStatusDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const r = await this.orders.bulkStatus(dto, req.user);
    const to = dto.status.toLowerCase().replace(/_/g, ' ');
    ok(res, bulkMessage(r, ['order', 'orders'], `marked ${to}`), r);
  }

  @Post('admin/orders/:id/notes')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async note(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderNoteDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Note added',
      await this.orders.addNote(id, dto.note, req.user.id),
      HttpStatus.CREATED,
    );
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
    const order = await this.orders.changeStatus(id, dto, req.user);
    // Names the order and where it went (D-110).
    const to = dto.status.toLowerCase().replace(/_/g, ' ');
    ok(res, `${order.orderNumber} is now ${to}`, order);
  }

  @Post('admin/orders/:id/hold')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async hold(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HoldOrderDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Order put on hold', await this.orders.hold(id, dto, req.user));
  }

  @Post('admin/orders/:id/release')
  @UseGuards(AuthGuard, Can('orders.manage'))
  async release(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReleaseHoldDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Hold released', await this.orders.releaseHold(id, dto, req.user));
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
