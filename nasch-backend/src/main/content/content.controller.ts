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
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { resolveLocale } from 'src/common/translation';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { dhakaDateTimeText } from 'src/common/dhaka-time';
import sendResponse from 'src/utils/sendResponse';
import {
  ContentListQueryDto,
  CreateBannerDto,
  CreateContentDto,
  CreateRedirectDto,
  CreateHomeSectionDto,
  HomeSectionsDto,
  UpdateHomeSectionDto,
  MenuParamDto,
  PostsQueryDto,
  PublishContentDto,
  RedirectLookupDto,
  SaveMenuDto,
  UpdateBannerDto,
  UpdateContentDto,
} from './content.dto';
import { ContentService } from './content.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

/** Pages, posts, banners, homepage order and redirects (M-45, D-51). */
@Revalidates('content')
@Controller()
export class ContentController {
  constructor(private readonly content: ContentService) {}

  // ---- storefront ----------------------------------------------------------

  @Get('content/home')
  async home(@Req() req: Request, @Res() res: Response) {
    ok(res, 'Homepage fetched', await this.content.home(resolveLocale(req)));
  }

  @Get('content/page-banners')
  async pageBanners(@Req() req: Request, @Res() res: Response) {
    ok(
      res,
      'Page banners fetched',
      await this.content.pageBanners(resolveLocale(req)),
    );
  }

  @Get('content/footer')
  async footer(@Req() req: Request, @Res() res: Response) {
    ok(res, 'Footer fetched', await this.content.footer(resolveLocale(req)));
  }

  @Get('content/menus')
  async menus(@Req() req: Request, @Res() res: Response) {
    ok(
      res,
      'Menus fetched',
      await this.content.publicMenus(resolveLocale(req)),
    );
  }

  @Get('content/pages/:slug')
  async page(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Page fetched', await this.content.page(slug, resolveLocale(req)));
  }

  @Get('content/posts')
  async posts(
    @Query() q: PostsQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { data, meta } = await this.content.posts(
      resolveLocale(req),
      q.pageNumber,
    );
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Posts fetched',
      meta,
      data,
    });
  }

  @Get('content/posts/:slug')
  async post(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Post fetched', await this.content.post(slug, resolveLocale(req)));
  }

  @Get('content/redirect')
  async redirect(@Query() q: RedirectLookupDto, @Res() res: Response) {
    ok(res, 'Redirect found', await this.content.lookupRedirect(q.path));
  }

  @Get('content/sitemap')
  async sitemap(@Res() res: Response) {
    ok(res, 'Content sitemap fetched', await this.content.sitemap());
  }

  // ---- console: pages and posts --------------------------------------------

  @Get('admin/content')
  @UseGuards(AuthGuard, Can('content.manage'))
  async list(@Query() q: ContentListQueryDto, @Res() res: Response) {
    ok(res, 'Content fetched', await this.content.list(q.kind));
  }

  @Get('admin/content/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async one(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Content fetched', await this.content.one(id));
  }

  @Post('admin/content')
  @UseGuards(AuthGuard, Can('content.manage'))
  async create(
    @Body() dto: CreateContentDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Saved as a draft',
      await this.content.create(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Patch('admin/content/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContentDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Saved', await this.content.update(id, dto, req.user.id));
  }

  @Post('admin/content/:id/publish')
  @UseGuards(AuthGuard, Can('content.manage'))
  async publish(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublishContentDto,
    @Res() res: Response,
  ) {
    const r = await this.content.publish(id, dto);
    // The notice says when the shop shows it (D-110).
    ok(
      res,
      r.state === 'SCHEDULED' && r.publishAt
        ? `Scheduled for ${dhakaDateTimeText(new Date(r.publishAt))} (Dhaka time)`
        : 'Published. The shop shows it within a few minutes.',
      r,
    );
  }

  @Post('admin/content/:id/unpublish')
  @UseGuards(AuthGuard, Can('content.manage'))
  async unpublish(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Taken down: it is a draft again',
      await this.content.unpublish(id),
    );
  }

  @Delete('admin/content/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Deleted', await this.content.remove(id));
  }

  // ---- console: banners ----------------------------------------------------

  @Get('admin/banners')
  @UseGuards(AuthGuard, Can('content.manage'))
  async banners(@Res() res: Response) {
    ok(res, 'Banners fetched', await this.content.banners());
  }

  @Post('admin/banners')
  @UseGuards(AuthGuard, Can('content.manage'))
  async createBanner(@Body() dto: CreateBannerDto, @Res() res: Response) {
    ok(
      res,
      'Banner created',
      await this.content.createBanner(dto),
      HttpStatus.CREATED,
    );
  }

  @Patch('admin/banners/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async updateBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBannerDto,
    @Res() res: Response,
  ) {
    ok(res, 'Banner saved', await this.content.updateBanner(id, dto));
  }

  @Delete('admin/banners/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async removeBanner(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    ok(res, 'Banner deleted', await this.content.removeBanner(id));
  }

  // ---- console: homepage ---------------------------------------------------

  @Get('admin/home-sections')
  @UseGuards(AuthGuard, Can('content.manage'))
  async sections(@Res() res: Response) {
    ok(res, 'Homepage sections fetched', await this.content.sections());
  }

  @Get('admin/home-sections/types')
  @UseGuards(AuthGuard, Can('content.manage'))
  sectionTypes(@Res() res: Response) {
    ok(res, 'Section types fetched', this.content.sectionTypes());
  }

  @Put('admin/home-sections')
  @UseGuards(AuthGuard, Can('content.manage'))
  async saveSections(@Body() dto: HomeSectionsDto, @Res() res: Response) {
    ok(res, 'Homepage saved', await this.content.saveSections(dto));
  }

  @Post('admin/home-sections')
  @UseGuards(AuthGuard, Can('content.manage'))
  async createSection(@Body() dto: CreateHomeSectionDto, @Res() res: Response) {
    ok(
      res,
      'Section added',
      await this.content.createSection(dto),
      HttpStatus.CREATED,
    );
  }

  @Put('admin/home-sections/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async updateSection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHomeSectionDto,
    @Res() res: Response,
  ) {
    ok(res, 'Section saved', await this.content.updateSection(id, dto));
  }

  @Delete('admin/home-sections/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async removeSection(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    ok(res, 'Section deleted', await this.content.removeSection(id));
  }

  // ---- console: menus (D-58) -----------------------------------------------

  @Get('admin/menus/:menu')
  @UseGuards(AuthGuard, Can('content.manage'))
  async menu(@Param() p: MenuParamDto, @Res() res: Response) {
    ok(res, 'Menu fetched', await this.content.menu(p.menu));
  }

  @Put('admin/menus/:menu')
  @UseGuards(AuthGuard, Can('content.manage'))
  async saveMenu(
    @Param() p: MenuParamDto,
    @Body() dto: SaveMenuDto,
    @Res() res: Response,
  ) {
    const name = p.menu.charAt(0) + p.menu.slice(1).toLowerCase();
    ok(res, `${name} menu saved`, await this.content.saveMenu(p.menu, dto));
  }

  // ---- console: redirects --------------------------------------------------

  @Get('admin/redirects')
  @UseGuards(AuthGuard, Can('content.manage'))
  async redirects(@Res() res: Response) {
    ok(res, 'Redirects fetched', await this.content.redirects());
  }

  @Post('admin/redirects')
  @UseGuards(AuthGuard, Can('content.manage'))
  async createRedirect(
    @Body() dto: CreateRedirectDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Redirect added',
      await this.content.createRedirect(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Delete('admin/redirects/:id')
  @UseGuards(AuthGuard, Can('content.manage'))
  async removeRedirect(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    ok(res, 'Redirect removed', await this.content.removeRedirect(id));
  }
}
