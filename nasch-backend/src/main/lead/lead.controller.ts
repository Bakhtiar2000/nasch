import {
  Body,
  Controller,
  Get,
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
import { BotCheckGuard } from 'src/main/bot-check/bot-check.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse, { type ResponseMeta } from 'src/utils/sendResponse';
import {
  AssignLeadDto,
  ConvertLeadDto,
  CreateInquiryDto,
  CreateLeadDto,
  LeadNoteDto,
  LeadQueryDto,
  LeadStatusDto,
} from './lead.dto';
import { LeadService } from './lead.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
  meta?: ResponseMeta,
) => sendResponse(res, { statusCode, success: true, message, data, meta });

@Controller()
export class LeadController {
  constructor(private readonly leads: LeadService) {}

  /** Public: custom cakes, corporate gifting, bulk orders, events, questions. */
  @Post('inquiries')
  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  @UseGuards(BotCheckGuard)
  async inquire(
    @Body() dto: CreateInquiryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Thank you. We will call you soon.',
      await this.leads.inquire(dto, resolveLocale(req)),
      HttpStatus.CREATED,
    );
  }

  @Get('admin/leads')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async list(
    @Query() q: LeadQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { rows, meta } = await this.leads.list(q, req.user.id);
    ok(res, 'Leads fetched successfully', rows, HttpStatus.OK, meta);
  }

  @Get('admin/leads/summary')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async summary(@Req() req: Request, @Res() res: Response) {
    ok(res, 'Leads summary', await this.leads.summary(req.user.id));
  }

  @Get('admin/leads/assignees')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async assignees(@Res() res: Response) {
    ok(res, 'Assignees fetched successfully', await this.leads.assignees());
  }

  @Post('admin/leads')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async create(
    @Body() dto: CreateLeadDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Lead created',
      await this.leads.createByStaff(dto, req.user.id, resolveLocale(req)),
      HttpStatus.CREATED,
    );
  }

  @Get('admin/leads/:id')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async one(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Lead fetched successfully', await this.leads.get(id));
  }

  @Patch('admin/leads/:id/status')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LeadStatusDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Lead updated', await this.leads.setStatus(id, dto, req.user.id));
  }

  @Post('admin/leads/:id/assign')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignLeadDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Lead assigned', await this.leads.assign(id, dto, req.user.id));
  }

  @Post('admin/leads/:id/notes')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async note(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LeadNoteDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Note added', await this.leads.note(id, dto, req.user.id));
  }

  @Post('admin/leads/:id/convert')
  @UseGuards(AuthGuard, Can('crm.manage'))
  async convert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertLeadDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(res, 'Lead converted', await this.leads.convert(id, dto, req.user.id));
  }
}
