import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { OwnerOnly } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { SaveIntegrationDto } from './integration.dto';
import { IntegrationService } from './integration.service';

/** Credentials are the owner's alone (not a grantable permission). */
@Controller('integrations')
@UseGuards(AuthGuard, OwnerOnly())
export class IntegrationController {
  constructor(private readonly integrations: IntegrationService) {}

  @Get()
  async list(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Integrations fetched successfully',
      data: await this.integrations.list(),
    });
  }

  @Put(':key')
  async save(
    @Param('key') key: string,
    @Body() dto: SaveIntegrationDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Integration saved',
      data: await this.integrations.save(key, dto, req.user.id),
    });
  }
}
