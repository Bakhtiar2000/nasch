import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { resolveLocale } from 'src/common/translation';
import { OptionalAuthGuard } from 'src/guard/optional-auth.guard';
import sendResponse from 'src/utils/sendResponse';
import { AddCartItemDto, SetCartItemDto } from './cart.dto';
import { CartService } from './cart.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) =>
  sendResponse(res, {
    statusCode,
    success: true,
    message,
    data,
  });

/** The browser's own cart token, kept in its storage and sent as a header. */
export const cartToken = (req: Request) => {
  const t = req.headers['x-cart-token'];
  return typeof t === 'string' && /^[a-f0-9]{64}$/.test(t) ? t : undefined;
};

/**
 * The browser's analytics visitor id (D-114), sent only with "add to basket",
 * so a guest basket can be matched to the browser's owner in the console.
 */
export const visitorId = (req: Request) => {
  const v = req.headers['x-visitor-id'];
  return typeof v === 'string' && /^[0-9a-f]{32}$/.test(v) ? v : undefined;
};

@Controller('cart')
@UseGuards(OptionalAuthGuard)
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  async get(@Req() req: Request, @Res() res: Response) {
    ok(
      res,
      'Cart fetched successfully',
      await this.cart.view(req.user?.id, cartToken(req), resolveLocale(req)),
    );
  }

  @Post('items')
  async add(
    @Body() dto: AddCartItemDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const cart = await this.cart.add(
      req.user?.id,
      cartToken(req),
      dto.variantId,
      dto.quantity,
      resolveLocale(req),
      visitorId(req),
    );
    // The shop says "basket"; a short shelf is said, not hidden (D-110).
    ok(
      res,
      cart.adjusted
        ? 'We added what we have in stock to your basket'
        : 'Added to your basket',
      cart,
      HttpStatus.CREATED,
    );
  }

  @Patch('items/:variantId')
  async set(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: SetCartItemDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Basket updated',
      await this.cart.setQuantity(
        req.user?.id,
        cartToken(req),
        variantId,
        dto.quantity,
        resolveLocale(req),
      ),
    );
  }

  @Delete('items/:variantId')
  async remove(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Removed from your basket',
      await this.cart.remove(
        req.user?.id,
        cartToken(req),
        variantId,
        resolveLocale(req),
      ),
    );
  }
}
