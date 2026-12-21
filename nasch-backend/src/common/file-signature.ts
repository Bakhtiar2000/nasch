/**
 * What a file's first bytes say it is.
 *
 * The upload allow-list (`common/upload.ts`) checks the **declared** MIME type,
 * which the browser — or anyone with curl — chooses. While uploads went to
 * Cloudinary, Cloudinary itself refused a text file wearing a `.png` name
 * (docs/qa/FINDINGS.md Q53). An S3 bucket stores whatever bytes it is given and
 * serves them back under the declared type, so that check now has to happen
 * here, before anything is stored.
 *
 * Signatures are grouped by **container**, not by exact type, because some
 * containers legitimately carry several declared types: an ISO-BMFF `ftyp` box
 * is MP4, QuickTime or AVIF, and an EBML header is WebM or Matroska. What must
 * never pass is a declared type whose container the bytes do not have.
 */
type Container = 'jpeg' | 'png' | 'gif' | 'webp' | 'isobmff' | 'ebml' | 'pdf';

const CONTAINER_FOR_TYPE: Record<string, Container> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'isobmff',
  'video/mp4': 'isobmff',
  'video/quicktime': 'isobmff',
  'video/webm': 'ebml',
  'video/x-matroska': 'ebml',
  'application/pdf': 'pdf',
};

function startsWith(bytes: Buffer, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

function ascii(bytes: Buffer, offset: number, length: number): string {
  return bytes.subarray(offset, offset + length).toString('latin1');
}

/** The container the bytes actually have, or `null` for none we accept. */
export function sniffContainer(bytes: Buffer): Container | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'png';
  }
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') {
    return 'gif';
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return 'webp';
  }
  if (ascii(bytes, 4, 4) === 'ftyp') return 'isobmff';
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'ebml';
  if (ascii(bytes, 0, 5) === '%PDF-') return 'pdf';
  return null;
}

/**
 * Whether the bytes are what the declared type claims. An unknown declared
 * type is refused: the allow-list should have stopped it already, and a type
 * this table does not know is a type nothing has checked.
 */
export function contentMatchesType(bytes: Buffer, mimetype: string): boolean {
  const expected = CONTAINER_FOR_TYPE[mimetype];
  if (!expected) return false;
  return sniffContainer(bytes) === expected;
}
