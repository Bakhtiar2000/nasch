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
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import {
  CreateAttributeDto,
  OptionDto,
  SaveProductTypeDto,
  UpdateAttributeDto,
} from './product-type.dto';
import { ProductTypeService } from './product-type.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  status = HttpStatus.OK,
) => sendResponse(res, { statusCode: status, success: true, message, data });

@Revalidates('catalogue')
@Controller('admin')
export class ProductTypeController {
  constructor(private readonly types: ProductTypeService) {}

  @Get('attributes')
  @UseGuards(AuthGuard, Can('products.view'))
  async attributes(@Res() res: Response) {
    ok(res, 'Attributes fetched successfully', await this.types.attributes());
  }

  @Post('attributes')
  @UseGuards(AuthGuard, Can('products.manage'))
  async createAttribute(@Body() dto: CreateAttributeDto, @Res() res: Response) {
    ok(
      res,
      'Attribute created',
      await this.types.createAttribute(dto),
      HttpStatus.CREATED,
    );
  }

  @Patch('attributes/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async updateAttribute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAttributeDto,
    @Res() res: Response,
  ) {
    ok(res, 'Attribute saved', await this.types.updateAttribute(id, dto));
  }

  @Post('attributes/:id/options')
  @UseGuards(AuthGuard, Can('products.manage'))
  async addOption(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OptionDto,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Option added',
      await this.types.addOption(id, dto),
      HttpStatus.CREATED,
    );
  }

  @Patch('attribute-options/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async updateOption(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OptionDto,
    @Res() res: Response,
  ) {
    ok(res, 'Option saved', await this.types.updateOption(id, dto));
  }

  @Delete('attribute-options/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async removeOption(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    await this.types.removeOption(id);
    ok(res, 'Option deleted', null);
  }

  @Get('product-types')
  @UseGuards(AuthGuard, Can('products.view'))
  async list(@Res() res: Response) {
    ok(res, 'Product types fetched successfully', await this.types.types());
  }

  @Post('product-types')
  @UseGuards(AuthGuard, Can('products.manage'))
  async create(@Body() dto: SaveProductTypeDto, @Res() res: Response) {
    ok(
      res,
      'Product type created',
      await this.types.saveType(null, dto),
      HttpStatus.CREATED,
    );
  }

  @Put('product-types/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveProductTypeDto,
    @Res() res: Response,
  ) {
    ok(res, 'Product type saved', await this.types.saveType(id, dto));
  }

  @Delete('product-types/:id')
  @UseGuards(AuthGuard, Can('products.manage'))
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    await this.types.removeType(id);
    ok(res, 'Product type deleted', null);
  }
}
