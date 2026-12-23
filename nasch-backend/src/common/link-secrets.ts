/**
 * The keys behind links sent in messages and behind analytics visitor keys
 * (R-23), kept apart from the session secret.
 *
 * Tracking and unsubscribe links sit in SMS and email for days or for ever, so
 * they must survive a rotation of `ACCESS_SECRET` (which signs everyone out and
 * is the first thing rotated after a suspected leak). They are signed with
 * `LINK_SECRET`; `LINK_SECRET_PREVIOUS` (comma-separated) still opens links
 * signed before a rotation of `LINK_SECRET` itself. Analytics visitor and
 * session keys use `ANALYTICS_SECRET`; rotating it only restarts visitor counts.
 *
 * Outside development and test, boot requires both (env.validation.ts). On a
 * developer's machine an unset one falls back to `ACCESS_SECRET`, which is what
 * every link was signed with before R-23.
 */
type Read = (name: string) => string | undefined;

const value = (read: Read, name: string) => {
  const raw = read(name)?.trim();
  return raw ? raw : undefined;
};

export interface LinkKeys {
  /** Signs new links; empty when nothing is configured (links are then not offered). */
  sign: string;
  /** Opens a link: the current key first, then any previous ones. */
  verify: string[];
}

export function linkKeys(read: Read): LinkKeys {
  const sign = value(read, 'LINK_SECRET') ?? value(read, 'ACCESS_SECRET') ?? '';
  const previous = (value(read, 'LINK_SECRET_PREVIOUS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const verify = [...new Set([sign, ...previous].filter(Boolean))];
  return { sign, verify };
}

export function analyticsSecret(read: Read): string {
  return value(read, 'ANALYTICS_SECRET') ?? value(read, 'ACCESS_SECRET') ?? '';
}
