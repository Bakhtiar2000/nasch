import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Patch,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import type { Response } from 'express';
import { IdDto } from 'src/common/id.dto';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { LocationService } from './location.service';

class CountryQueryDto {
  @IsOptional() @IsString() @Length(2, 2) country?: string;
}
class ParentQueryDto {
  @IsString() @Length(36, 36) parentId: string;
}
class ActiveDto {
  @IsBoolean() isActive: boolean;
}
class LevelParamDto extends IdDto {
  @IsIn(['division', 'district', 'thana']) level:
    'division' | 'district' | 'thana';
}

@Controller('locations')
export class LocationController {
  constructor(private readonly locations: LocationService) {}

  @Get('divisions')
  async divisions(@Query() q: CountryQueryDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Divisions fetched',
      data: await this.locations.divisions(q.country),
    });
  }

  @Get('districts')
  async districts(@Query() q: ParentQueryDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Districts fetched',
      data: await this.locations.districts(q.parentId),
    });
  }

  @Get('thanas')
  async thanas(@Query() q: ParentQueryDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Thanas fetched',
      data: await this.locations.thanas(q.parentId),
    });
  }

  /** Console: every district, for filters (D-59). */
  @Get('admin/districts')
  @UseGuards(AuthGuard, Can('orders.view'))
  async allDistricts(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Districts fetched',
      data: await this.locations.allDistricts(),
    });
  }

  @Patch(':level/:id')
  @UseGuards(AuthGuard, Can('settings.manage'))
  async setActive(
    @Param() p: LevelParamDto,
    @Body() dto: ActiveDto,
    @Res() res: Response,
  ) {
    await this.locations.setActive(p.level, p.id, dto.isActive);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: dto.isActive
        ? 'Switched on for delivery'
        : 'Switched off for delivery',
      data: null,
    });
  }
}
