import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { IdDto } from 'src/common/id.dto';
import { AuthGuard } from 'src/guard/auth.guard';
import sendResponse from 'src/utils/sendResponse';
import { CreateOccasionDto } from './occasion.dto';
import { OccasionService } from './occasion.service';

/** The caller's own reminders: the account comes from the token, never the request. */
@Controller('users/me/occasions')
@UseGuards(AuthGuard)
export class OccasionController {
  constructor(private readonly occasions: OccasionService) {}

  @Get()
  async list(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Reminders fetched',
      data: await this.occasions.list(req.user.id),
    });
  }

  @Post()
  async create(
    @Body() dto: CreateOccasionDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Reminder saved',
      data: await this.occasions.create(req.user.id, dto),
    });
  }

  @Delete(':id')
  async remove(
    @Param() { id }: IdDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.occasions.remove(req.user.id, id);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Reminder deleted',
      data: null,
    });
  }
}
