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
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { resolveLocale } from 'src/common/translation';
import sendResponse from 'src/utils/sendResponse';
import { SaveCategoryDto } from './category.dto';
import { CategoryService } from './category.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

@Revalidates('catalogue')
@Controller()
export class CategoryController {
  constructor(private readonly categories: CategoryService) {}

  @Get('categories')
  async list(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Categories fetched successfully',
      data: await this.categories.flat(resolveLocale(req)),
    });
  }

  @Get('categories/tree')
  async tree(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Category tree fetched successfully',
      data: await this.categories.tree(resolveLocale(req)),
    });
  }

  @Get('categories/:slug')
  async bySlug(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Category fetched successfully',
      data: await this.categories.bySlug(slug, resolveLocale(req)),
    });
  }

  @Get('admin/categories')
  @UseGuards(AuthGuard, Can('products.view'))
  async adminList(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Categories fetched successfully',
      data: await this.categories.adminList(),
    });
  }

  @Post('admin/categories')
  @UseGuards(AuthGuard, Can('products.manage'))
  async create(@Body() dto: SaveCategoryDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Category created',
      data: await this.categories.create(dto),
    });
  }

  @Patch('admin/categories/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCategoryDto,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Category saved',
      data: await this.categories.update(id, dto),
    });
  }

  @Delete('admin/categories/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    await this.categories.remove(id);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Category deleted',
      data: null,
    });
  }
}
