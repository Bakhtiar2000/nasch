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
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import {
  BlackoutDto,
  SaveCapacityRuleDto,
  UsageQueryDto,
} from './capacity.dto';
import { CapacityService } from './capacity.service';

const ok = (
  res: Response,
  message: string,
  data: unknown,
  statusCode = HttpStatus.OK,
) => sendResponse(res, { statusCode, success: true, message, data });

@Controller('admin')
export class CapacityController {
  constructor(private readonly capacity: CapacityService) {}

  @Get('capacity-rules')
  @UseGuards(AuthGuard, Can('inventory.view'))
  async rules(@Res() res: Response) {
    ok(res, 'Capacity rules fetched successfully', await this.capacity.rules());
  }

  @Post('capacity-rules')
  @UseGuards(AuthGuard, Can('inventory.manage'))
  async create(@Body() dto: SaveCapacityRuleDto, @Res() res: Response) {
    ok(
      res,
      'Capacity rule created',
      await this.capacity.createRule(dto),
      HttpStatus.CREATED,
    );
  }

  @Put('capacity-rules/:id')
  @UseGuards(AuthGuard, Can('inventory.manage'))
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCapacityRuleDto,
    @Res() res: Response,
  ) {
    ok(res, 'Capacity rule updated', await this.capacity.updateRule(id, dto));
  }

  @Get('capacity-rules/:id/usage')
  @UseGuards(AuthGuard, Can('inventory.view'))
  async usage(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: UsageQueryDto,
    @Res() res: Response,
  ) {
    ok(
      res,
      'Capacity usage fetched successfully',
      await this.capacity.usage(id, q.from, q.to),
    );
  }

  @Get('blackout-dates')
  @UseGuards(AuthGuard, Can('inventory.view'))
  async blackouts(@Res() res: Response) {
    ok(
      res,
      'Closed days fetched successfully',
      await this.capacity.blackouts(),
    );
  }

  @Post('blackout-dates')
  @UseGuards(AuthGuard, Can('inventory.manage'))
  async addBlackout(@Body() dto: BlackoutDto, @Res() res: Response) {
    ok(
      res,
      'Closed day added',
      await this.capacity.addBlackout(dto),
      HttpStatus.CREATED,
    );
  }

  @Delete('blackout-dates/:id')
  @UseGuards(AuthGuard, Can('inventory.manage'))
  async removeBlackout(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    await this.capacity.removeBlackout(id);
    ok(res, 'Closed day removed', { id });
  }
}
