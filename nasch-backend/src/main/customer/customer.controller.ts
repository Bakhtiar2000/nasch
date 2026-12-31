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
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { requestOrigin } from 'src/main/audit/audit.interceptor';
import sendResponse, { type ResponseMeta } from 'src/utils/sendResponse';
import { CreateTagDto, CustomerQueryDto } from './customer.dto';
import { CustomerService } from './customer.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: ResponseMeta,
) => sendResponse(res, { statusCode, success: true, message, data, meta });

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('admin')
export class CustomerController {
  constructor(private readonly customers: CustomerService) {}

  @Get('customers')
  @UseGuards(AuthGuard, Can('customers.view'))
  async list(@Query() q: CustomerQueryDto, @Res() res: Response) {
    const { rows, counts, meta } = await this.customers.list(q);
    ok(res, 'Customers fetched successfully', { rows, counts }, 200, meta);
  }

  /** Personal data in a file: needs export rights as well. */
  @Get('customers/export')
  @UseGuards(AuthGuard, Can('customers.view', 'customers.export'))
  async export(
    @Query() q: CustomerQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const csv = await this.customers.exportCsv(q, requestOrigin(req));
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader(
        'Content-Disposition',
        'attachment; filename="nasch-customers.csv"',
      )
      .setHeader('Cache-Control', 'no-store')
      .send(csv);
  }

  @Get('customers/:id')
  @UseGuards(AuthGuard, Can('customers.view'))
  async detail(@Param('id', uuid) id: string, @Res() res: Response) {
    ok(res, 'Customer fetched successfully', await this.customers.detail(id));
  }

  @Put('customers/:id/tags/:tagId')
  @UseGuards(AuthGuard, Can('customers.manage'))
  async tag(
    @Param('id', uuid) id: string,
    @Param('tagId', uuid) tagId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Tag added', await this.customers.tag(id, tagId, req.user.id));
  }

  @Delete('customers/:id/tags/:tagId')
  @UseGuards(AuthGuard, Can('customers.manage'))
  async untag(
    @Param('id', uuid) id: string,
    @Param('tagId', uuid) tagId: string,
    @Res() res: Response,
  ) {
    ok(res, 'Tag removed', await this.customers.untag(id, tagId));
  }

  @Get('customer-tags')
  @UseGuards(AuthGuard, Can('customers.view'))
  async tags(@Res() res: Response) {
    ok(res, 'Tags fetched successfully', await this.customers.tags());
  }

  @Post('customer-tags')
  @UseGuards(AuthGuard, Can('customers.manage'))
  async createTag(
    @Body() dto: CreateTagDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Tag created',
      await this.customers.createTag(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Delete('customer-tags/:id')
  @UseGuards(AuthGuard, Can('customers.manage'))
  async deleteTag(@Param('id', uuid) id: string, @Res() res: Response) {
    ok(res, 'Tag deleted', await this.customers.deleteTag(id));
  }
}
