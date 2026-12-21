import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import { NotificationService } from './notification.service';

const ok = (res: Response, message: string, data: unknown) =>
  sendResponse(res, {
    statusCode: HttpStatus.OK,
    success: true,
    message,
    data,
  });

@Controller('admin/notifications')
@UseGuards(AuthGuard, Can('notifications.manage'))
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  async list(
    @Query('status') status: string | undefined,
    @Res() res: Response,
  ) {
    const s =
      status === 'PENDING' || status === 'SENT' || status === 'FAILED'
        ? status
        : undefined;
    ok(
      res,
      'Notifications fetched successfully',
      await this.notifications.list(s),
    );
  }

  @Post(':id/retry')
  async retry(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    await this.notifications.retry(id);
    ok(res, 'Queued for another try', { id });
  }
}
