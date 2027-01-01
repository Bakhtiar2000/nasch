import {
  BadRequestException,
  Body,
  Controller,
  Delete,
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
import { plainToInstance } from 'class-transformer';
import { IsString, MaxLength, validateSync } from 'class-validator';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can, CanAny } from 'src/guard/permission.guard';
import { resolveLocale } from 'src/common/translation';
import sendResponse from 'src/utils/sendResponse';
import { bulkMessage } from 'src/utils/bulk';
import type { ProductStatus } from 'src/generated/prisma';
import {
  AdminProductQueryDto,
  BulkProductStatusDto,
  PublicProductQueryDto,
  SaveProductDto,
  RecentProductsQueryDto,
} from './product.dto';
import { ProductService } from './product.service';
import { Revalidates } from 'src/main/revalidation/revalidation';
import { EXCLUDE_PREFIX } from './free-from';

class ClickDto {
  @IsString() @MaxLength(120) query: string;
  @IsString() @MaxLength(60) productId: string;
}

/**
 * The storefront query takes arbitrary `f_<attribute>=a,b` filters, which the
 * whitelisting pipe would refuse; so they are split off and the rest validated.
 */
function parsePublicQuery(raw: Record<string, unknown>) {
  const filters: Record<string, string[]> = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    // `f_key` keeps products with any of the values; `x_key` ("free from",
    // D-102) keeps products declared without any of them.
    if ((k.startsWith('f_') || k.startsWith('x_')) && typeof v === 'string')
      filters[(k.startsWith('x_') ? EXCLUDE_PREFIX : '') + k.slice(2)] = v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
    else rest[k] = v;
  }
  const dto = plainToInstance(PublicProductQueryDto, rest, {
    enableImplicitConversion: false,
  });
  const errors = validateSync(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length)
    throw new BadRequestException(
      Object.values(errors[0].constraints ?? {})[0] ?? 'Invalid query',
    );
  return {
    dto,
    filters: Object.fromEntries(Object.entries(filters).slice(0, 10)),
  };
}

const ok = (
  res: Response,
  message: string,
  data: unknown,
  status = HttpStatus.OK,
  meta?: never,
) =>
  sendResponse(res, { statusCode: status, success: true, message, data, meta });

/** What a bulk status change did, for its notice (D-110). */
const PRODUCT_DONE: Record<ProductStatus, string> = {
  ACTIVE: 'published',
  DRAFT: 'moved to draft',
  ARCHIVED: 'archived',
};

@Controller()
export class ProductController {
  constructor(private readonly products: ProductService) {}

  // ---- public ----------------------------------------------------------

  @Get('products')
  async list(@Req() req: Request, @Res() res: Response) {
    const { dto, filters } = parsePublicQuery(req.query);
    const out = await this.products.list(dto, filters, resolveLocale(req));
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Products fetched successfully',
      data: out.data,
      meta: out.meta,
    });
  }

  /** Public: what the storefront sitemap lists (slugs and last change only). */
  @Get('catalogue/sitemap')
  async sitemap(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Sitemap fetched successfully',
      data: await this.products.sitemap(),
    });
  }

  /** Public: every live variant, priced now, for the storefront's shopping feeds. */
  @Get('catalogue/feed')
  async feed(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Product feed fetched successfully',
      data: await this.products.feed(),
    });
  }

  @Get('products/facets')
  async facets(@Req() req: Request, @Res() res: Response) {
    const { dto } = parsePublicQuery(req.query);
    ok(
      res,
      'Facets fetched successfully',
      await this.products.facets(dto, resolveLocale(req)),
    );
  }

  /** Public: cards for the slugs a browser remembers as recently viewed (≤ 12). */
  @Get('products/recent')
  async recent(
    @Query() q: RecentProductsQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Products fetched successfully',
      await this.products.cardsBySlugs(q.slugs, resolveLocale(req)),
    );
  }

  /** Products bought with this one by several customers (M-72, D-104). */
  @Get('products/:slug/together')
  async together(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Products fetched successfully',
      await this.products.boughtTogether(slug, resolveLocale(req)),
    );
  }

  @Get('products/:slug')
  async detail(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Product fetched successfully',
      await this.products.detail(slug, resolveLocale(req)),
    );
  }

  @Get('search/suggest')
  async suggest(
    @Query('q') q: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Suggestions fetched successfully',
      await this.products.suggest(
        String(q ?? '').slice(0, 120),
        resolveLocale(req),
      ),
    );
  }

  @Get('search/popular')
  async popular(@Res() res: Response) {
    ok(
      res,
      'Popular searches fetched successfully',
      await this.products.popular(),
    );
  }

  @Post('search/click')
  async click(@Body() dto: ClickDto, @Res() res: Response) {
    await this.products.click(dto.query, dto.productId);
    ok(res, 'Recorded', null);
  }

  // ---- admin -----------------------------------------------------------

  @Get('admin/search/zero-results')
  @UseGuards(AuthGuard, CanAny('products.view', 'reports.view'))
  async zero(@Res() res: Response) {
    ok(
      res,
      'Zero-result searches fetched successfully',
      await this.products.zeroResults(),
    );
  }

  @Get('admin/products')
  @UseGuards(
    AuthGuard,
    CanAny('products.view', 'products.manage', 'marketing.manage'),
  )
  async adminList(@Query() q: AdminProductQueryDto, @Res() res: Response) {
    const out = await this.products.adminList(q);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Products fetched successfully',
      data: out.data,
      meta: out.meta,
    });
  }

  @Get('admin/products/:id')
  @UseGuards(AuthGuard, Can('products.view'))
  async adminGet(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Product fetched successfully',
      await this.products.adminGet(id, req.user),
    );
  }

  @Revalidates('catalogue')
  @Post('admin/products')
  @UseGuards(AuthGuard, Can('products.manage'))
  async create(
    @Body() dto: SaveProductDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Product created',
      await this.products.save(null, dto, req.user),
      HttpStatus.CREATED,
    );
  }

  @Revalidates('catalogue')
  @Put('admin/products/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveProductDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Product saved', await this.products.save(id, dto, req.user));
  }

  /** Publish, unpublish or archive several at once (D-109). */
  @Revalidates('catalogue')
  @Post('admin/products/bulk-status')
  @UseGuards(AuthGuard, Can('products.manage'))
  async bulkStatus(
    @Body() dto: BulkProductStatusDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const r = await this.products.bulkStatus(dto, req.user);
    ok(
      res,
      bulkMessage(r, ['product', 'products'], PRODUCT_DONE[dto.status]),
      r,
    );
  }

  @Revalidates('catalogue')
  @Delete('admin/products/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.products.archive(id, req.user);
    ok(res, 'Product archived', null);
  }
}
