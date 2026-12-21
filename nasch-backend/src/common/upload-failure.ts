import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Turn a failed upload into a response that says what actually went wrong.
 *
 * Every controller that stores a file caught *any* failure and answered 408
 * "Please try again with a smaller file or check your connection" — in a
 * hand-built body, outside the standard error envelope (docs/qa/FINDINGS.md
 * Q53). Content that is not what it claims is now refused before the store is
 * ever called (`common/file-signature.ts`, thrown as a 415 HttpException, which
 * passes straight through here), so what reaches this function is the store
 * itself failing: too slow, or refusing.
 *
 * Thrown, never returned, so it reaches `GlobalErrorHandlerFilter` and carries
 * the same `{ success, message, statusCode, path, method }` as every other
 * error the frontend unwraps.
 */
export function uploadFailure(error: unknown): HttpException {
  if (error instanceof HttpException) return error;

  const { name, message } = describe(error);

  // `AbortSignal.timeout` rejects with a TimeoutError; the S3 client's own
  // socket timeouts say so in the message.
  if (name === 'TimeoutError' || /time(d)?\s?out/i.test(message)) {
    return new HttpException(
      'The file store did not answer in time. Please try again.',
      HttpStatus.GATEWAY_TIMEOUT,
    );
  }

  return new HttpException(
    'The file could not be stored. Please try again.',
    HttpStatus.BAD_GATEWAY,
  );
}

function describe(error: unknown): { name: string; message: string } {
  if (error && typeof error === 'object') {
    const record = error as { name?: unknown; message?: unknown };
    return {
      name: typeof record.name === 'string' ? record.name : '',
      message: typeof record.message === 'string' ? record.message : '',
    };
  }
  return { name: '', message: typeof error === 'string' ? error : '' };
}
