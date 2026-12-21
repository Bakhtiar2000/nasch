import { contentMatchesType, sniffContainer } from './file-signature';

const bytes = (...parts: (number[] | string)[]) =>
  Buffer.concat(
    parts.map((p) =>
      typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p),
    ),
  );

const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'rest');
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0], 'rest');
const MP4 = bytes([0, 0, 0, 0x18], 'ftypisom', 'rest');
const WEBP = bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 ');
const WEBM = bytes([0x1a, 0x45, 0xdf, 0xa3], 'rest');
const PDF = bytes('%PDF-1.7\n');

/**
 * A bucket stores whatever it is given, so the bytes are checked against the
 * declared type before upload — Cloudinary used to do this for us (QA Q53).
 */
describe('file signatures', () => {
  it.each([
    ['image/png', PNG],
    ['image/jpeg', JPEG],
    ['image/webp', WEBP],
    ['image/gif', bytes('GIF89a', 'rest')],
    ['image/avif', bytes([0, 0, 0, 0x1c], 'ftypavif')],
    ['video/mp4', MP4],
    ['video/quicktime', bytes([0, 0, 0, 0x14], 'ftypqt  ')],
    ['video/webm', WEBM],
    ['video/x-matroska', WEBM],
    ['application/pdf', PDF],
  ])('accepts a real %s', (type, content) => {
    expect(contentMatchesType(content, type)).toBe(true);
  });

  it('refuses text wearing an image type (the Q53 fixture)', () => {
    const text = Buffer.from('This is not an image, it is plain text.\n');
    expect(sniffContainer(text)).toBeNull();
    expect(contentMatchesType(text, 'image/png')).toBe(false);
  });

  it('refuses a real file declared as a different type', () => {
    expect(contentMatchesType(PDF, 'image/png')).toBe(false);
    expect(contentMatchesType(PNG, 'image/jpeg')).toBe(false);
  });

  it('refuses a type the table does not know, even with valid bytes', () => {
    expect(contentMatchesType(PNG, 'image/svg+xml')).toBe(false);
  });

  it('refuses an empty or truncated buffer', () => {
    expect(contentMatchesType(Buffer.alloc(0), 'image/png')).toBe(false);
    expect(contentMatchesType(Buffer.from([0x89, 0x50]), 'image/png')).toBe(
      false,
    );
  });
});
