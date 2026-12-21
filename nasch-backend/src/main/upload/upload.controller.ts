import {
  BadRequestException,
  Controller,
  HttpStatus,
  Post,
  Res,
  UploadedFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileUploadInterceptor } from 'src/common/upload.interceptor';
import { AuthGuard } from 'src/guard/auth.guard';
import { CanAny } from 'src/guard/permission.guard';
import { StorageService } from 'src/lib/storage.service';
import sendResponse from 'src/utils/sendResponse';

const MEDIA_UPLOADERS = CanAny('products.manage', 'content.manage');

/**
 * Console uploads: product, banner and blog media. Public bucket, generated
 * keys, bytes checked against the declared type, size limit per kind.
 * Customer evidence (returns) uses the private bucket from its own module.
 */
@Controller('uploads')
@UseGuards(AuthGuard, MEDIA_UPLOADERS)
export class UploadController {
  constructor(private readonly storage: StorageService) {}

  @Post('image')
  @FileUploadInterceptor('file', 'image')
  async image(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Res() res: Response,
  ) {
    if (!file)
      throw new BadRequestException('Attach an image in the "file" field');
    const stored = await this.storage.upload(file, 'media');
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Image uploaded',
      data: stored,
    });
  }

  @Post('video')
  @FileUploadInterceptor('file', 'video')
  async video(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Res() res: Response,
  ) {
    if (!file)
      throw new BadRequestException('Attach a video in the "file" field');
    const stored = await this.storage.upload(file, 'media');
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Video uploaded',
      data: stored,
    });
  }
}
