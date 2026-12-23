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
import sendResponse from 'src/utils/sendResponse';
import { CreateCampaignDto, UpdateCampaignDto } from './campaign.dto';
import { CampaignService } from './campaign.service';
import { Revalidates } from 'src/main/revalidation/revalidation';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

/** Shoppers reach a campaign through its collection page (D-47). */
@Revalidates('catalogue')
@Controller('admin/campaigns')
export class CampaignController {
  constructor(private readonly campaigns: CampaignService) {}

  @Get()
  @UseGuards(AuthGuard, Can('marketing.manage'))
  async list(@Res() res: Response) {
    ok(res, 'Campaigns fetched successfully', await this.campaigns.list());
  }

  @Post()
  @UseGuards(AuthGuard, Can('marketing.manage'))
  async create(
    @Body() dto: CreateCampaignDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Campaign created',
      await this.campaigns.create(dto, req.user.id),
      HttpStatus.CREATED,
    );
  }

  @Patch(':id')
  @UseGuards(AuthGuard, Can('marketing.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampaignDto,
    @Res() res: Response,
  ) {
    ok(res, 'Campaign updated', await this.campaigns.update(id, dto));
  }

  @Delete(':id')
  @UseGuards(AuthGuard, Can('marketing.manage'))
  async remove(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    ok(res, 'Campaign deleted', await this.campaigns.remove(id));
  }
}
