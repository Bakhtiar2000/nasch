/**
 * Narrowing a caught value.
 *
 * Its own module rather than a corner of another one, because it is used well
 * beyond the multipart controllers it was written for — the mailer and the
 * order service reach for it too.
 */

/**
 * The message from something caught, whatever it turned out to be.
 *
 * `catch (error: any)` followed by `error.message` appeared seventeen times and
 * is unsound twice over: a thrown value need not be an `Error`, and typing it
 * `any` disables every check on what follows. `unknown` is what a catch binding
 * actually is; this narrows it in one place.
 */
export function errorMessage(
  error: unknown,
  fallback = 'Unknown error',
): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return fallback;
}
