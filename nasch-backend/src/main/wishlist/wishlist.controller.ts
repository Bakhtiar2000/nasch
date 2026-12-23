import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { resolveLocale } from 'src/common/translation';
import { AuthGuard } from 'src/guard/auth.guard';
import sendResponse from 'src/utils/sendResponse';
import { WishlistService } from './wishlist.service';

const ok = (res: Response, message: string, data: unknown) =>
  sendResponse(res, {
    statusCode: HttpStatus.OK,
    success: true,
    message,
    data,
  });

/** A signed-in customer's saved products. */
@Controller('wishlist')
@UseGuards(AuthGuard)
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  async list(@Req() req: Request, @Res() res: Response) {
    ok(
      res,
      'Wishlist fetched successfully',
      await this.wishlist.list(req.user.id, resolveLocale(req)),
    );
  }

  /** Just the ids, for the hearts on product cards. */
  @Get('ids')
  async ids(@Req() req: Request, @Res() res: Response) {
    ok(
      res,
      'Wishlist fetched successfully',
      await this.wishlist.ids(req.user.id),
    );
  }

  @Put(':productId')
  async add(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Saved to your wishlist',
      await this.wishlist.add(req.user.id, productId),
    );
  }

  @Delete(':productId')
  async remove(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Removed from your wishlist',
      await this.wishlist.remove(req.user.id, productId),
    );
  }
}
