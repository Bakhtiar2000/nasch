import {
  Controller,
  Get,
  HttpStatus,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { ReportQueryDto, ReportTypeDto, WebVitalsQueryDto } from './report.dto';
import { ReportService } from './report.service';

@Controller('admin/reports')
export class ReportController {
  constructor(private readonly reports: ReportService) {}

  @Get('overview')
  @UseGuards(AuthGuard, Can('reports.view'))
  async overview(@Query() q: ReportQueryDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Report fetched successfully',
      data: await this.reports.overview(q),
    });
  }

  /** Real-visitor page speed (D-86); anonymous aggregates. */
  @Get('web-vitals')
  @UseGuards(AuthGuard, Can('reports.view'))
  async webVitals(@Query() q: WebVitalsQueryDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Page speed fetched successfully',
      data: await this.reports.webVitals(q),
    });
  }

  /** Delivery outcomes (M-62, D-95): aggregates only. */
  @Get('delivery')
  @UseGuards(AuthGuard, Can('reports.view'))
  async delivery(@Query() q: ReportQueryDto, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Delivery outcomes fetched successfully',
      data: await this.reports.delivery(q),
    });
  }

  /** Aggregates only, no personal data: `reports.view` is enough. */
  @Get(':type.csv')
  @UseGuards(AuthGuard, Can('reports.view'))
  async csv(
    @Param() p: ReportTypeDto,
    @Query() q: ReportQueryDto,
    @Res() res: Response,
  ) {
    const csv = await this.reports.csv(p.type, q);
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="nasch-${p.type}.csv"`,
      )
      .setHeader('Cache-Control', 'no-store')
      .send(csv);
  }
}
