import { UseInterceptors, applyDecorators } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import {
  EnforceFieldSizes,
  FieldPolicy,
  multerOptionsFor,
  type UploadKind,
} from './upload';

/**
 * Every upload route uses one of these: files are held in memory (never on
 * disk), the type is an allow-list per kind, and the per-field size limit is
 * enforced right after the parse by `EnforceFieldSizes` (multer applies one
 * limit per *request*, which would let a video allowance become the image one).
 */
function upload(policies: FieldPolicy[], interceptor: unknown) {
  return applyDecorators(
    UseInterceptors(
      interceptor as never,
      new EnforceFieldSizes(policies) as never,
    ),
  );
}

/** One file (`maxCount = 1`) or several under `fieldName`, of one kind. */
export function FileUploadInterceptor(
  fieldName: string,
  kind: UploadKind,
  maxCount = 1,
) {
  const policies: FieldPolicy[] = [{ field: fieldName, kind, maxCount }];
  const options = multerOptionsFor(policies);
  return upload(
    policies,
    maxCount === 1
      ? FileInterceptor(fieldName, options)
      : FilesInterceptor(fieldName, maxCount, options),
  );
}

/** An image (or several) under `fieldName`. */
export const UploadInterceptor = (fieldName: string, maxCount = 1) =>
  FileUploadInterceptor(fieldName, 'image', maxCount);
