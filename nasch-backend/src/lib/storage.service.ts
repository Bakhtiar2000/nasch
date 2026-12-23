import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { contentMatchesType } from 'src/common/file-signature';
import { uploadFailure } from 'src/common/upload-failure';

export interface StoredFile {
  bucket: string;
  key: string;
  /** Public, permanent URL — what gets saved on the product, brand or user. */
  url: string;
}

/** A file in the private bucket. It has no URL of its own; see `signedUrl`. */
export interface PrivateFile {
  bucket: string;
  key: string;
}

/** How long a signed link to a private file works. Long enough to open it. */
const SIGNED_URL_SECONDS = 5 * 60;

const EXTENSION_FOR_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-matroska': '.mkv',
  'application/pdf': '.pdf',
};

/**
 * S3-compatible object storage — MinIO locally, any S3 provider in production.
 * The same shape HexSchool uses (`hexschool-backend/src/modules/storage`), with
 * one deliberate difference: **URLs are public and permanent, not signed.**
 * Everything stored here is a catalogue image, a brand logo, a product video or
 * manual, or a profile picture — things the storefront shows to anyone — and
 * the URL is saved on the row, so a signed URL would stop working an hour after
 * the upload. The bucket therefore needs anonymous *read* (download) access and
 * nothing more; `docker-compose.yml` sets exactly that for local MinIO.
 *
 * Replaced Cloudinary (2026-09-25). Rows written before the move still hold
 * `res.cloudinary.com` URLs, which keep working and stay in the frontend's
 * `remotePatterns`.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBase: string;
  private readonly privateBucket: string | null;
  private readonly signer: S3Client;

  constructor(config: ConfigService) {
    const endpoint = config.getOrThrow<string>('S3_ENDPOINT');
    this.bucket = config.getOrThrow<string>('S3_BUCKET');
    this.client = new S3Client({
      endpoint,
      region: config.get<string>('S3_REGION') || 'us-east-1',
      // MinIO serves buckets as paths (`host/bucket/key`); AWS prefers
      // virtual hosts. Only the exact string "false" turns path style off.
      forcePathStyle: config.get<string>('S3_FORCE_PATH_STYLE') !== 'false',
      credentials: {
        accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY'),
        secretAccessKey: config.getOrThrow<string>('S3_SECRET_KEY'),
      },
    });
    // Where browsers fetch objects from. Defaults to the path-style URL on the
    // API endpoint; set S3_PUBLIC_URL for a CDN or a public hostname.
    this.publicBase = (
      config.get<string>('S3_PUBLIC_URL') || `${endpoint}/${this.bucket}`
    ).replace(/\/+$/, '');

    // The private bucket (D-30): support attachments, which show a store's
    // console and its customers. **No anonymous access of any kind** — every
    // read is a signed link that expires in minutes, handed out only after
    // the caller's query proved they may see the file. Unset means the
    // feature that needs it says so, rather than falling back to the public
    // bucket.
    this.privateBucket = config.get<string>('S3_PRIVATE_BUCKET') || null;
    // A signature covers the host, so links must be signed for the address
    // browsers use. That is S3_ENDPOINT unless the API reaches storage on a
    // private network, in which case S3_SIGNING_ENDPOINT names the public one.
    const signingEndpoint = config.get<string>('S3_SIGNING_ENDPOINT');
    this.signer = signingEndpoint
      ? new S3Client({
          endpoint: signingEndpoint,
          region: config.get<string>('S3_REGION') || 'us-east-1',
          forcePathStyle: config.get<string>('S3_FORCE_PATH_STYLE') !== 'false',
          credentials: {
            accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY'),
            secretAccessKey: config.getOrThrow<string>('S3_SECRET_KEY'),
          },
        })
      : this.client;
  }

  /**
   * The public address of an object in the public bucket. For rows that store
   * the key rather than the URL — the storefront builder's pages (D-59) — so
   * the address is made on the way out and follows `S3_PUBLIC_URL` if the
   * bucket moves behind a CDN.
   */
  publicUrl(key: string): string {
    return `${this.publicBase}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  /** Whether an address points into this deployment's public bucket. */
  isPublicMedia(url: string): boolean {
    return url.startsWith(`${this.publicBase}/`) && !url.includes('..');
  }

  /** Whether private files can be stored at all on this deployment. */
  get privateConfigured(): boolean {
    return this.privateBucket !== null;
  }

  /**
   * Store an uploaded file from memory under `<folder>/<uuid><ext>`.
   *
   * **Nothing touches the local disk** (F-27): the multipart parser holds the
   * file as a buffer, and a buffer cannot be orphaned. The key is generated,
   * never taken from the uploader — the original filename arrives from a
   * browser — and the extension comes from the verified type, not the name.
   *
   * The bytes are checked against the declared type first (Q53): a bucket,
   * unlike Cloudinary, stores and serves whatever it is given.
   */
  async upload(
    file: Express.Multer.File,
    folder = 'uploads',
  ): Promise<StoredFile> {
    if (!contentMatchesType(file.buffer, file.mimetype)) {
      throw new UnsupportedMediaTypeException(
        `"${file.originalname}" is not a real ${file.mimetype} file. Check that it is a real image, video or document, not a renamed file.`,
      );
    }

    const key = `${folder}/${randomUUID()}${EXTENSION_FOR_TYPE[file.mimetype] ?? ''}`;
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          ContentLength: file.size,
          // Served inline for images and video; the browser still never gets
          // to guess the type, because it is stated.
          CacheControl: 'public, max-age=31536000, immutable',
        }),
        { abortSignal: AbortSignal.timeout(60_000) },
      );
    } catch (error) {
      this.logger.error(
        `Upload to bucket "${this.bucket}" failed: ${(error as Error)?.name ?? 'unknown'}`,
      );
      throw uploadFailure(error);
    }

    return { bucket: this.bucket, key, url: `${this.publicBase}/${key}` };
  }

  /** Remove an object this service stored. Unknown keys are not an error. */
  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  /**
   * Store a file in the **private** bucket. The same checks as `upload` —
   * the bytes must be what the type says, the key is ours — but the object
   * is never cacheable by anything in between, and it gets no URL.
   */
  async uploadPrivate(
    file: Express.Multer.File,
    folder: string,
  ): Promise<PrivateFile> {
    const bucket = this.requirePrivateBucket();
    if (!contentMatchesType(file.buffer, file.mimetype)) {
      throw new UnsupportedMediaTypeException(
        `"${file.originalname}" is not a real ${file.mimetype} file. Check that it is a real image or PDF, not a renamed file.`,
      );
    }
    const key = `${folder}/${randomUUID()}${EXTENSION_FOR_TYPE[file.mimetype] ?? ''}`;
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          ContentLength: file.size,
          CacheControl: 'private, no-store',
        }),
        { abortSignal: AbortSignal.timeout(60_000) },
      );
    } catch (error) {
      this.logger.error(
        `Upload to the private bucket failed: ${(error as Error)?.name ?? 'unknown'}`,
      );
      throw uploadFailure(error);
    }
    return { bucket, key };
  }

  /**
   * A link to one private file that works for five minutes. The caller must
   * already have proved the requester may see it — this only signs.
   *
   * The response type is fixed to what was stored, and the name is sent
   * percent-encoded, so neither the browser's sniffing nor a crafted file
   * name can change how the file is handled. Images open inline; anything
   * else downloads.
   */
  async signedUrl(
    key: string,
    file: { fileName: string; contentType: string },
  ): Promise<string> {
    const bucket = this.requirePrivateBucket();
    const disposition = file.contentType.startsWith('image/')
      ? 'inline'
      : 'attachment';
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentType: file.contentType,
        ResponseContentDisposition: `${disposition}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
        ResponseCacheControl: 'private, no-store',
      }),
      { expiresIn: SIGNED_URL_SECONDS },
    );
  }

  /** Remove a private file. Unknown keys are not an error. */
  async deletePrivate(key: string): Promise<void> {
    const bucket = this.requirePrivateBucket();
    await this.client.send(
      new DeleteObjectCommand({ Bucket: bucket, Key: key }),
    );
  }

  /**
   * Delete every private file under a prefix — a store's checkout uploads
   * when it is erased (D-40). Lists with the server's credentials, as
   * `deleteTenantFiles` does; the prefix must name one store's folder.
   */
  async deletePrivatePrefix(prefix: string): Promise<number> {
    if (!/^[a-z-]+\/[0-9a-f-]{36}\/$/.test(prefix)) {
      throw new Error(`Refusing to delete private files under "${prefix}"`);
    }
    const Bucket = this.requirePrivateBucket();
    let deleted = 0;
    let ContinuationToken: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken }),
      );
      const keys = (page.Contents ?? [])
        .map((object) => object.Key)
        .filter((key): key is string => !!key && key.startsWith(prefix));
      if (keys.length) {
        await this.client.send(
          new DeleteObjectsCommand({
            Bucket,
            Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
          }),
        );
        deleted += keys.length;
      }
      ContinuationToken = page.IsTruncated
        ? page.NextContinuationToken
        : undefined;
    } while (ContinuationToken);
    return deleted;
  }

  private requirePrivateBucket(): string {
    if (!this.privateBucket) {
      throw new HttpException(
        'File attachments are not configured on this server.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return this.privateBucket;
  }
}
