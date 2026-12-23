import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { resolveLocale } from 'src/common/translation';
import sendResponse from 'src/utils/sendResponse';
import { SaveCollectionDto } from './collection.dto';
import { CollectionService } from './collection.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  status = HttpStatus.OK,
) => sendResponse(res, { statusCode: status, success: true, message, data });

@Revalidates('catalogue')
@Controller()
export class CollectionController {
  constructor(private readonly collections: CollectionService) {}

  @Get('collections')
  async list(@Req() req: Request, @Res() res: Response) {
    ok(
      res,
      'Collections fetched successfully',
      await this.collections.publicList(resolveLocale(req)),
    );
  }

  @Get('collections/:slug')
  async one(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Collection fetched successfully',
      await this.collections.publicOne(slug, resolveLocale(req)),
    );
  }

  @Get('admin/collections')
  @UseGuards(AuthGuard, Can('products.view'))
  async adminList(@Res() res: Response) {
    ok(
      res,
      'Collections fetched successfully',
      await this.collections.adminList(),
    );
  }

  @Post('admin/collections')
  @UseGuards(AuthGuard, Can('products.manage'))
  async create(@Body() dto: SaveCollectionDto, @Res() res: Response) {
    ok(
      res,
      'Collection created',
      await this.collections.save(null, dto),
      HttpStatus.CREATED,
    );
  }

  @Put('admin/collections/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCollectionDto,
    @Res() res: Response,
  ) {
    ok(res, 'Collection saved', await this.collections.save(id, dto));
  }

  @Delete('admin/collections/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    await this.collections.remove(id);
    ok(res, 'Collection deleted', null);
  }
}
