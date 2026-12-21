import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import sendResponse from 'src/utils/sendResponse';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import { AuditService } from './audit.service';
import { AuditLogQueryDto } from './audit.dto';

/**
 * The owner and admins read the log; staff do not (Module 19). Nobody writes
 * it through the API, and nobody edits or deletes it at all — there is no
 * route for either, and the table refuses both by trigger.
 */
const READERS = Can('audit.view');

@Controller('audit-logs')
@UseGuards(AuthGuard, READERS)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  async list(@Query() query: AuditLogQueryDto, @Res() res: Response) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from >= to) {
      throw new HttpException(
        '"from" must be before "to"',
        HttpStatus.BAD_REQUEST,
      );
    }
    const result = await this.auditService.list(
      {
        entityType: query.entityType,
        entityId: query.entityId?.trim() || undefined,
        userId: query.userId,
        action: query.action,
        from,
        to,
        searchTerm: query.searchTerm?.trim() || undefined,
      },
      query.pageNumber ?? 1,
      query.pageSize ?? 25,
    );
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Audit log fetched successfully',
      meta: result.meta,
      data: result.data,
    });
  }

  /** What the filters can offer: record types, people and actions in the log. */
  @Get('facets')
  async facets(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Audit log filters fetched successfully',
      data: await this.auditService.facets(),
    });
  }
}
