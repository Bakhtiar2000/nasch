import { BadRequestException } from '@nestjs/common';

/**
 * Read the JSON-encoded DTO out of a multipart request's `text` field.
 *
 * Every upload endpoint takes its body this way — the files arrive as parts and
 * the DTO arrives as one JSON string beside them (see `common/api-multipart.ts`
 * for the Swagger side of the same arrangement). Nine controllers were each
 * doing `JSON.parse(text)` inline, which had two problems:
 *
 * - **Malformed JSON was answered with a 500.** `JSON.parse` throws
 *   `SyntaxError`, which carries no `status`, so `GlobalErrorHandlerFilter`
 *   fell through to "Internal server error" — telling a caller the server broke
 *   when the caller sent something unparseable. It is a 400, and now says so.
 * - **The result was `any`**, so every field read off it afterwards was
 *   unchecked, which is most of what the lint gate was complaining about in
 *   these files.
 *
 * A non-object — `"null"`, `"[]"`, `"42"` — is refused for the same reason:
 * `plainToInstance` given an array returns something that is not the DTO at all,
 * and validation then passes on a shape nobody intended.
 */
export function parseJsonBody(
  text: string | undefined,
  field = 'text',
): Record<string, unknown> {
  if (text === undefined || text === '') return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Deliberately does not echo the parse error or the input back: the
    // message names the field, which is what the caller needs, and nothing
    // else, since the field can hold anything the caller chose to send.
    throw new BadRequestException(
      `The "${field}" field must contain valid JSON`,
    );
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new BadRequestException(
      `The "${field}" field must contain a JSON object`,
    );
  }

  return parsed as Record<string, unknown>;
}
