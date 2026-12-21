import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';

const MB = 1024 * 1024;

function byteLimit(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * What may be uploaded, and how large.
 *
 * Nothing enforced either of these before (F-27): any file of any type and any
 * size was accepted, written to local disk and handed to the file store.
 */
export const UPLOAD_LIMITS = {
  image: byteLimit('UPLOAD_MAX_IMAGE_BYTES', 5 * MB),
  video: byteLimit('UPLOAD_MAX_VIDEO_BYTES', 25 * MB),
  document: byteLimit('UPLOAD_MAX_DOCUMENT_BYTES', 10 * MB),
  // A screenshot or a PDF on a support ticket (D-30).
  attachment: byteLimit('UPLOAD_MAX_ATTACHMENT_BYTES', 10 * MB),
} as const;

export type UploadKind = keyof typeof UPLOAD_LIMITS;

/**
 * An allow-list, not a deny-list.
 *
 * A deny-list of "dangerous" extensions is the classic way to get this wrong:
 * the set of things a browser or a downstream tool will execute is not
 * enumerable, and it grows. These are the types the product actually uses.
 *
 * The check here is on the **declared** MIME type, which the client controls,
 * so on its own it is a usability guard — it stops the wrong file being picked,
 * not a determined attacker mislabelling one. The bytes are then checked
 * against that type by `StorageService.upload` (`common/file-signature.ts`)
 * before anything is stored, because an S3 bucket — unlike Cloudinary, which
 * this replaced — will store and serve whatever it is given. And nothing is
 * ever served from this application: every upload goes to object storage and
 * comes back as a URL.
 */
export const ALLOWED_TYPES: Record<UploadKind, readonly string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
  video: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska'],
  document: ['application/pdf'],
  // What a shop needs to show support a problem: a screenshot, or a PDF (an
  // invoice, a gateway statement). Stored in the private bucket only.
  attachment: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
  ],
};

/** One upload field: what it is called, what it accepts, how many. */
export interface FieldPolicy {
  field: string;
  kind: UploadKind;
  maxCount: number;
}

export function describeBytes(bytes: number): string {
  return `${Math.round((bytes / MB) * 10) / 10} MB`;
}

/**
 * Multer options for a set of fields.
 *
 * **Storage is in memory.** Disk storage was the whole of F-27: a file that
 * failed on the way to the file store stayed behind, nothing served `./uploads` so
 * the leftovers were unreachable, and on a container platform the directory is
 * wiped on every deploy anyway. Buffers cannot be orphaned.
 *
 * The cost is RAM, which is why `limits` below is not optional. `fileSize` is
 * necessarily the **largest** limit across the fields, because multer applies
 * one size limit per request rather than per field; the smaller per-field
 * limits are enforced afterwards by `EnforceFieldSizes`. So the worst case a
 * request can hold before anything rejects it is `files x fileSize` — with the
 * defaults, 12 x 25 MB. Lower `UPLOAD_MAX_VIDEO_BYTES` to lower that ceiling.
 */
export function multerOptionsFor(policies: readonly FieldPolicy[]) {
  const kindByField = new Map(policies.map((p) => [p.field, p.kind]));
  const maxFileSize = Math.max(...policies.map((p) => UPLOAD_LIMITS[p.kind]));
  const maxFiles = policies.reduce((sum, p) => sum + p.maxCount, 0);

  return {
    // No `storage` key: multer defaults to memory storage, which is the point.
    limits: {
      fileSize: maxFileSize,
      files: maxFiles,
      // Multipart carries the JSON payload in a `text` part on these routes,
      // so the field-size limit has to be big enough for a product body.
      fieldSize: 1 * MB,
    },
    fileFilter: (
      _req: Request,
      file: Express.Multer.File,
      cb: (error: Error | null, acceptFile: boolean) => void,
    ) => {
      const kind = kindByField.get(file.fieldname);
      if (!kind) {
        // Not one of the declared fields. Multer's own LIMIT_UNEXPECTED_FILE
        // would also catch this; saying so plainly is friendlier.
        return cb(
          new BadRequestException(
            `Unexpected upload field "${file.fieldname}"`,
          ),
          false,
        );
      }

      if (!ALLOWED_TYPES[kind].includes(file.mimetype)) {
        return cb(
          new UnsupportedMediaTypeException(
            `"${file.originalname}" is ${file.mimetype}, which is not accepted for ${file.fieldname}. Allowed: ${ALLOWED_TYPES[kind].join(', ')}.`,
          ),
          false,
        );
      }

      return cb(null, true);
    },
  };
}

/**
 * The per-field size limit multer cannot express.
 *
 * Multer takes a single `fileSize` for the whole request, so on a route that
 * accepts both a 25 MB video and images, nothing would stop a 25 MB "image".
 * This runs immediately after the parse — the files are already buffers by then
 * — and rejects anything over its own field's limit with a message that names
 * the file and the number, which multer's bare "File too large" never does.
 *
 * It is a correctness guard, not a memory one: the bytes have already been read
 * by the time it runs. The memory ceiling is `multerOptionsFor`'s to state.
 */
@Injectable()
export class EnforceFieldSizes implements NestInterceptor {
  constructor(private readonly policies: readonly FieldPolicy[]) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();

    for (const policy of this.policies) {
      for (const file of filesForField(request, policy.field)) {
        const limit = UPLOAD_LIMITS[policy.kind];
        if (file.size > limit) {
          throw new PayloadTooLargeException(
            `"${file.originalname}" is ${describeBytes(file.size)}; the limit for ${policy.field} is ${describeBytes(limit)}.`,
          );
        }
      }
    }

    return next.handle();
  }
}

/**
 * Multer leaves the parsed files in one of three shapes depending on which
 * interceptor ran: a single `file`, an array of `files`, or an object keyed by
 * field name. Reading all three here keeps the call sites from caring.
 */
function filesForField(request: Request, field: string): Express.Multer.File[] {
  const single = request.file;
  if (single) return single.fieldname === field ? [single] : [];

  const many = request.files;
  if (!many) return [];
  if (Array.isArray(many)) return many.filter((f) => f.fieldname === field);
  return many[field] ?? [];
}
