/**
 * An uploader's file name, kept for display only. Path parts, control
 * characters and anything over 120 characters go; a storage key is never
 * derived from it. Shared by support attachments (D-30) and checkout uploads
 * (D-40).
 */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f"<>]/g, '').trim();
  return (clean || 'file').slice(0, 120);
}
