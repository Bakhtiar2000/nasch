import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { redactUrl } from 'src/common/redact';
import { mapPrismaError } from './prisma-error';
import { reportException } from 'src/sentry';

/**
 * An error thrown by Express middleware, before Nest ever sees the request.
 *
 * `body-parser` raises `PayloadTooLargeError` this way when a request exceeds
 * the size limit set in `main.ts`. These are `http-errors` instances, not Nest
 * `HttpException`s, so without this branch a correctly refused 200 kB body is
 * reported as **500 Internal Server Error** — telling the caller the server
 * broke when in fact it did exactly its job, and burying a client mistake in
 * the alerting for real faults.
 *
 * `expose` is the library's own flag for "this message is safe to send back";
 * anything it marks private gets a generic line instead.
 */
type HttpErrorLike = { status: number; message: string; expose?: boolean };

function isHttpErrorLike(e: unknown): e is HttpErrorLike {
  if (typeof e !== 'object' || e === null) return false;
  const status: unknown = (e as { status?: unknown }).status;
  return (
    typeof status === 'number' &&
    status >= 400 &&
    status <= 599 &&
    typeof (e as { message?: unknown }).message === 'string'
  );
}

/**
 * Did this 404 come from the router, or from a service?
 *
 * The distinction is worth being exact about, because two things depend on it
 * pulling in opposite directions:
 *
 * - **A service's 404 must keep its own message.** "Order not found" is the
 *   answer; replacing it with "API Not Found" tells the customer their order
 *   is a broken endpoint. Every 404 used to be rewritten that way, which was
 *   harmless only by accident — nothing in this codebase throws Nest's
 *   `NotFoundException`, they all use `HttpException(msg, 404)`. The moment
 *   someone reached for the idiomatic class their message would vanish.
 * - **An unmatched route must keep answering "API Not Found".** That string is
 *   the signal `docs/qa/sweeps/route-existence.cjs` uses to tell a route that
 *   does not exist from a resource that does not exist. Blur the two and the
 *   sweep silently becomes a test that always passes.
 *
 * So rather than guessing from the class, this rebuilds the exact message Nest
 * itself throws — `Cannot ${method} ${originalUrl}`, from
 * `routes-resolver.js` — and matches on it. A service would have to throw that
 * precise string to be mistaken for the router.
 */
function isUnmatchedRoute(exception: HttpException, request: Request): boolean {
  if (!(exception instanceof NotFoundException)) return false;
  return (
    exception.message === `Cannot ${request.method} ${request.originalUrl}`
  );
}

@Catch()
export class GlobalErrorHandlerFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (!exception) {
      Logger.error('Caught undefined exception!');
      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        success: false,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Unknown error occurred',
        path: request?.originalUrl || request?.url || 'unknown',
        method: request?.method || 'unknown',
      });
      return;
    }

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string = 'Internal server error';
    let errorDetails: string | Record<string, unknown> | undefined = undefined;

    const prisma = mapPrismaError(exception, request?.method ?? '');

    if (prisma) {
      // Every Prisma error used to fall through as a 500 unless it was P2002.
      status = prisma.status;
      message = prisma.message;
      errorDetails = prisma.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (isUnmatchedRoute(exception, request)) {
        message = 'API Not Found';
      } else if (exception instanceof BadRequestException) {
        /**
         * A 400 carries its reason in one of three shapes, and the third was
         * being thrown away.
         *
         * `new BadRequestException('why')` does not produce a string response
         * — it produces `{ message: 'why', error: 'Bad Request', statusCode }`.
         * With only the string and array cases handled, that fell to the final
         * branch and was answered with `res.error`, which is the constant
         * "Bad Request". Every deliberately written reason was replaced by the
         * word for its own status code.
         *
         * It mattered in exactly the places most worth a clear answer: the
         * upload allow-list telling a customer which file types are accepted
         * (F-27), and the multipart body parser naming the field whose JSON
         * would not parse. Both said something useful; both arrived as
         * "Bad Request".
         *
         * Array first, because that is class-validator's shape and those
         * messages are the most specific of all.
         */
        const res = exceptionResponse as
          { message?: string | string[]; error?: string } | string;

        if (typeof res === 'string') {
          message = res;
        } else if (Array.isArray(res.message)) {
          // class-validator returns one entry per failed constraint.
          message = res.message.map((msg) => `${msg}`)[0];
        } else if (typeof res.message === 'string') {
          message = res.message;
        } else {
          message = res.error || 'Bad Request';
        }
      } else {
        // `getResponse()` is a string for `new HttpException('text', code)` and
        // an object for the built-in exceptions, whose `message` may itself be
        // an array. The previous `as any` quietly allowed an array to be
        // assigned to a `string`, which reaches the client as "a,b".
        const raw =
          typeof exceptionResponse === 'string'
            ? exceptionResponse
            : (exceptionResponse as { message?: unknown }).message;

        if (typeof raw === 'string') {
          message = raw;
        } else if (Array.isArray(raw) && typeof raw[0] === 'string') {
          message = raw[0];
        } else {
          message = 'Http Exception occurred';
        }
      }
      // A service may say more than a sentence: the storefront builder's
      // 400 lists every problem with the path to its field, and its 409
      // carries the version that won (D-59). Only an object the service
      // built and named `errorDetails` travels — never anything else on the
      // response, which for a built-in exception is Nest's own shape.
      const details =
        typeof exceptionResponse === 'object' && exceptionResponse !== null
          ? (exceptionResponse as { errorDetails?: unknown }).errorDetails
          : undefined;
      if (
        typeof details === 'object' &&
        details !== null &&
        !Array.isArray(details)
      ) {
        errorDetails = details as Record<string, unknown>;
      }
    } else if (isHttpErrorLike(exception)) {
      status = exception.status;
      message =
        exception.expose === false ? 'Request rejected' : exception.message;
    }

    if (prisma?.retryAfter)
      response.setHeader('Retry-After', String(prisma.retryAfter));
    response.status(status).json({
      success: false,
      message,
      statusCode: status,
      errorDetails,
      // Redacted like the logs: error bodies get captured by browser error
      // reporting and proxies, and the query may carry a phone or the
      // tracking link's token.
      path: redactUrl(request?.originalUrl || request?.url || 'unknown'),
      method: request?.method || 'unknown',
    });

    /**
     * Only a 5xx is this application's fault, and only a 5xx gets a stack.
     *
     * Logging every exception at error level with its stack made the log volume
     * a function of what callers send: a burst against a rate-limited endpoint
     * writes one stack per *rejected* request, so the cheapest way to fill the
     * disk is to trip the defence that exists to stop you. A 4xx is a normal
     * outcome — a wrong password, an expired token, a hit limit — and is worth
     * one line without a stack.
     *
     * A Prisma error that was translated to a 4xx still gets its real message
     * logged: the client is told what it did wrong, and the server keeps the
     * detail that would otherwise have described the schema to a stranger.
     */
    // `originalUrl`: an error thrown in middleware (an unknown shop, D-32)
    // sees `url` relative to the middleware's mount, i.e. "/".
    const where = `${request.method} ${redactUrl(request.originalUrl || request.url)}`;
    if (prisma?.retryAfter) {
      // The database is away: one line per request, not one stack. An outage
      // under load would otherwise write thousands of identical traces.
      const code = (exception as { code?: unknown }).code;
      Logger.error(
        `Database unavailable at ${where}${typeof code === 'string' ? ` (${code})` : ''}`,
      );
      reportException(exception, { where, statusCode: status });
    } else if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      Logger.error(`Exception caught at ${where}`, exception);

      /**
       * The one place a 5xx is reported outward.
       *
       * Here rather than in a `SentryGlobalFilter`, because that filter would
       * have to sit in front of this one and would then own the response —
       * and the response shape is the contract every RTK Query slice unwraps.
       * Reporting from inside the existing filter keeps the envelope this
       * class produces and adds nothing to the path when no DSN is set.
       *
       * Only 5xx. A 404 or a failed validation is the caller being told what
       * it did wrong, not a fault worth waking anyone for; reporting those is
       * how an error inbox becomes noise nobody reads.
       */
      reportException(exception, { where, statusCode: status });
    } else {
      Logger.warn(`${status} at ${where}: ${message}`);
      if (prisma && exception instanceof Error) {
        Logger.warn(`  prisma: ${exception.message.split('\n')[0]}`);
      }
    }
  }
}
