import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { of } from 'rxjs';
import {
  ALLOWED_TYPES,
  EnforceFieldSizes,
  FieldPolicy,
  UPLOAD_LIMITS,
  describeBytes,
  multerOptionsFor,
} from './upload';

// A representative multi-field policy (the shape a product form will use).
const PRODUCT_FILE_POLICIES: FieldPolicy[] = [
  { field: 'images', kind: 'image', maxCount: 10 },
  { field: 'videoUrl', kind: 'video', maxCount: 1 },
  { field: 'manualUrl', kind: 'document', maxCount: 1 },
];

const file = (over: Partial<Express.Multer.File>): Express.Multer.File =>
  ({
    fieldname: 'file',
    originalname: 'photo.png',
    mimetype: 'image/png',
    size: 1000,
    ...over,
  }) as Express.Multer.File;

const AVATAR: FieldPolicy[] = [{ field: 'file', kind: 'image', maxCount: 1 }];

describe('upload policy', () => {
  describe('storage', () => {
    it('never configures disk storage', () => {
      // The whole of F-27: a file that failed on the way to Cloudinary stayed
      // behind on a disk nothing served and every deploy wiped. Multer defaults
      // to memory when `storage` is absent, so the absence is the fix.
      expect(multerOptionsFor(AVATAR)).not.toHaveProperty('storage');
    });
  });

  describe('limits', () => {
    it('sets a size limit at all', () => {
      expect(multerOptionsFor(AVATAR).limits.fileSize).toBe(
        UPLOAD_LIMITS.image,
      );
    });

    it('caps the number of files at the sum of the fields', () => {
      expect(multerOptionsFor(PRODUCT_FILE_POLICIES).limits.files).toBe(12);
    });

    it('takes the largest field limit, because multer has only one', () => {
      // Which is exactly why EnforceFieldSizes exists below.
      expect(multerOptionsFor(PRODUCT_FILE_POLICIES).limits.fileSize).toBe(
        UPLOAD_LIMITS.video,
      );
    });
  });

  describe('the type filter', () => {
    const filter = multerOptionsFor(PRODUCT_FILE_POLICIES).fileFilter;
    const run = (f: Express.Multer.File) => {
      const cb = jest.fn();
      filter({} as never, f, cb);
      return cb.mock.calls[0] as [Error | null, boolean];
    };

    it('accepts a declared type on its own field', () => {
      expect(run(file({ fieldname: 'images' }))).toEqual([null, true]);
    });

    it('accepts a PDF as the manual', () => {
      const f = file({
        fieldname: 'manualUrl',
        mimetype: 'application/pdf',
        originalname: 'manual.pdf',
      });
      expect(run(f)).toEqual([null, true]);
    });

    it('refuses a PDF offered as an image, with 415', () => {
      const [error, accepted] = run(
        file({ fieldname: 'images', mimetype: 'application/pdf' }),
      );

      expect(accepted).toBe(false);
      expect(error).toBeInstanceOf(UnsupportedMediaTypeException);
      // The message has to say what was wrong and what is allowed; an admin
      // whose upload silently vanishes has no way to work it out.
      expect(error?.message).toContain('application/pdf');
      expect(error?.message).toContain('image/png');
    });

    it('refuses an executable whatever it is called', () => {
      const f = file({
        fieldname: 'images',
        originalname: 'totally-a-cat.png',
        mimetype: 'application/x-msdownload',
      });
      expect(run(f)[1]).toBe(false);
    });

    it('refuses a field nobody declared, with 400', () => {
      const [error, accepted] = run(file({ fieldname: 'surprise' }));

      expect(accepted).toBe(false);
      expect(error).toBeInstanceOf(BadRequestException);
    });

    it('is an allow-list — every accepted type is named', () => {
      // A deny-list of "dangerous" extensions is not enumerable and grows.
      for (const types of Object.values(ALLOWED_TYPES)) {
        expect(types.length).toBeGreaterThan(0);
      }
      expect(ALLOWED_TYPES.document).toEqual(['application/pdf']);
    });
  });

  describe('EnforceFieldSizes — the per-field limit multer cannot express', () => {
    const next: CallHandler = { handle: () => of('ok') };

    const contextWith = (files: Record<string, Express.Multer.File[]>) =>
      ({
        switchToHttp: () => ({ getRequest: () => ({ files }) }),
      }) as unknown as ExecutionContext;

    const interceptor = new EnforceFieldSizes(PRODUCT_FILE_POLICIES);

    it('lets a normal upload through', () => {
      const context = contextWith({
        images: [file({ fieldname: 'images', size: 1000 })],
      });

      expect(() => interceptor.intercept(context, next)).not.toThrow();
    });

    it('refuses an image under the route limit but over the image limit', () => {
      // The case the whole class exists for. Multer's single limit on this
      // route is the *video* limit, so without this an image could arrive at
      // 25 MB — five times what an image is allowed.
      const oversized = file({
        fieldname: 'images',
        size: UPLOAD_LIMITS.image + 1,
      });
      expect(oversized.size).toBeLessThan(UPLOAD_LIMITS.video);

      expect(() =>
        interceptor.intercept(contextWith({ images: [oversized] }), next),
      ).toThrow(PayloadTooLargeException);
    });

    it('names the file and both numbers, unlike multer', () => {
      const context = contextWith({
        images: [
          file({
            fieldname: 'images',
            originalname: 'huge.png',
            size: UPLOAD_LIMITS.image + 1,
          }),
        ],
      });

      expect(() => interceptor.intercept(context, next)).toThrow(/huge\.png/);
      expect(() => interceptor.intercept(context, next)).toThrow(
        new RegExp(describeBytes(UPLOAD_LIMITS.image)),
      );
    });

    it('allows a video up to the video limit on the same request', () => {
      const context = contextWith({
        videoUrl: [
          file({
            fieldname: 'videoUrl',
            mimetype: 'video/mp4',
            size: UPLOAD_LIMITS.video,
          }),
        ],
      });

      expect(() => interceptor.intercept(context, next)).not.toThrow();
    });

    it('checks a single-file upload too, not just keyed fields', () => {
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            file: file({ fieldname: 'file', size: UPLOAD_LIMITS.image + 1 }),
          }),
        }),
      } as unknown as ExecutionContext;

      expect(() =>
        new EnforceFieldSizes(AVATAR).intercept(context, next),
      ).toThrow(PayloadTooLargeException);
    });
  });
});
