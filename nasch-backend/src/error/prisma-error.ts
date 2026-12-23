import { HttpStatus } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';

export interface MappedError {
  status: number;
  message: string;
  /** Safe to send to the client. Never the raw Prisma message. */
  details?: Record<string, unknown>;
  /** Seconds to send as `Retry-After` (a temporary outage). */
  retryAfter?: number;
}

/**
 * The database could not be reached or could not take the query in time:
 * Prisma's own codes (unreachable, timed out, connection closed, pool or
 * transaction-start timeout, too many connections) and, under the pg driver
 * adapter, the socket error codes it passes through as the error code.
 * Measured in M-47: stopping the database under load answered every request
 * with 500 until these were mapped.
 */
export const UNAVAILABLE_CODES = new Set([
  'P1001',
  'P1002',
  'P1008',
  'P1017',
  'P2024',
  'P2028',
  'P2037',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P01', // admin_shutdown: the server is going away
  '57P03', // cannot_connect_now: starting up or shutting down
]);

/** How a dropped or refused connection reads when no code says so. */
const DROPPED =
  /Connection terminated|closed the connection|ECONNRESET|ECONNREFUSED|database system is (starting up|shutting down)/;

/**
 * A raw query or a database error carries the real cause in its message or
 * metadata (`Raw query failed. Code: N/A. Message: Server has closed the
 * connection`, `Database error. Code: 57P03`), not in the Prisma code.
 */
function lostConnection(exception: Prisma.PrismaClientKnownRequestError) {
  const text = `${exception.message} ${JSON.stringify(exception.meta ?? {})}`;
  return DROPPED.test(text) || /\b57P0[13]\b/.test(text);
}

const UNAVAILABLE: MappedError = {
  status: HttpStatus.SERVICE_UNAVAILABLE,
  message: 'The service is temporarily unavailable. Please try again.',
  retryAfter: 5,
};

/**
 * The columns a constraint touched, when Prisma tells us.
 *
 * `meta.target` is the one piece of Prisma's metadata worth forwarding: it
 * names the field a form should highlight. Everything else in a Prisma error —
 * and the message above all — describes the query, the model and the schema,
 * which is not the client's business.
 */
export function fields(meta: Record<string, unknown> | undefined): string[] {
  const target = meta?.target ?? adapterConstraintFields(meta);
  // Postgres names a mixed-case column quoted ("phoneNumber") — the quotes
  // are SQL syntax, not part of the field a form knows.
  const unquote = (name: unknown) => String(name).replace(/^"(.*)"$/, '$1');
  if (Array.isArray(target)) return target.map(unquote);
  if (typeof target === 'string') return [unquote(target)];
  return [];
}

/**
 * Under a driver adapter (`@prisma/adapter-pg`, which this project uses) Prisma
 * leaves `meta.target` unset and reports the columns at
 * `meta.driverAdapterError.cause.constraint.fields` instead — so every 409 said
 * "A record with this value already exists" and named nothing, and a form could
 * not tell the user which of their fields was taken (docs/qa/FINDINGS.md Q39).
 * Only the field names are read; the constraint's name and the driver's
 * message stay on the server.
 */
function adapterConstraintFields(
  meta: Record<string, unknown> | undefined,
): unknown {
  const adapterError = meta?.driverAdapterError as
    { cause?: { constraint?: { fields?: unknown } } } | undefined;
  return adapterError?.cause?.constraint?.fields;
}

/** `phoneNumber` → `phone number`: the message is read by a person. */
function spoken(field: string): string {
  return field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
}

function listFields(meta: Record<string, unknown> | undefined): string {
  const names = fields(meta).map(spoken);
  if (names.length === 0) return 'value';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Turn a Prisma error into an HTTP answer.
 *
 * Only `P2002` was mapped before; everything else fell through as **500
 * Internal Server Error**. That is wrong twice over. It tells the caller the
 * server broke when they sent a bad id, and it buries genuine client mistakes
 * in the alerting for real faults — the same shape of problem as the 413 in
 * Phase 3.1. `P2025` was the sharpest case: deleting or updating a row that is
 * not there is an everyday 404, and it was reported as a crash.
 *
 * Returns `undefined` for anything not recognised, so the caller keeps its own
 * 500 and the code gets logged rather than guessed at.
 */
export function mapPrismaError(
  exception: unknown,
  method: string,
): MappedError | undefined {
  if (exception instanceof Prisma.PrismaClientValidationError) {
    // The message names models, fields and the shape of the query. That is a
    // description of the schema, and it used to be sent to the client verbatim
    // as `errorDetails`. It is logged instead.
    return {
      status: HttpStatus.BAD_REQUEST,
      message: 'The request did not match what this endpoint expects',
    };
  }

  if (exception instanceof Prisma.PrismaClientInitializationError) {
    // The database is unreachable or refused us. Nothing the caller did.
    return UNAVAILABLE;
  }
  if (
    (exception instanceof Prisma.PrismaClientUnknownRequestError &&
      DROPPED.test(exception.message)) ||
    // The pg pool can throw its own error, unwrapped, when a connection dies
    // as it is handed out.
    (exception instanceof Error &&
      !(exception instanceof Prisma.PrismaClientKnownRequestError) &&
      (DROPPED.test(exception.message) ||
        UNAVAILABLE_CODES.has(String((exception as { code?: unknown }).code))))
  ) {
    return UNAVAILABLE;
  }

  if (!(exception instanceof Prisma.PrismaClientKnownRequestError)) {
    return undefined;
  }

  const meta = exception.meta;
  if (UNAVAILABLE_CODES.has(exception.code) || lostConnection(exception))
    return UNAVAILABLE;

  switch (exception.code) {
    case 'P2000':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: `The value for ${listFields(meta)} is too long`,
        details: { fields: fields(meta) },
      };

    case 'P2002':
      // 409, not 400. The request was well formed; it lost a race with the
      // state of the world, which is precisely what Conflict means — and the
      // difference matters to a caller deciding whether to retry.
      return {
        status: HttpStatus.CONFLICT,
        message: `A record with this ${listFields(meta)} already exists`,
        details: { fields: fields(meta) },
      };

    case 'P2003':
      // A foreign key was violated, and which error that is depends on the
      // direction. On a DELETE the row is still referenced by others, which is
      // a conflict. On a write the row being referenced does not exist, which
      // is bad input. Same Prisma code, two different answers.
      return method === 'DELETE'
        ? {
            status: HttpStatus.CONFLICT,
            message:
              'This record is still referenced by others and cannot be deleted',
          }
        : {
            status: HttpStatus.BAD_REQUEST,
            message: 'A referenced record does not exist',
          };

    case 'P2011':
      return {
        status: HttpStatus.BAD_REQUEST,
        message: `${listFields(meta)} is required`,
        details: { fields: fields(meta) },
      };

    case 'P2014':
      return {
        status: HttpStatus.CONFLICT,
        message: 'This change would break a required relation',
      };

    case 'P2025':
      // The one that mattered most: `update`/`delete` against a row that is not
      // there. An everyday 404 that was answering 500.
      return {
        status: HttpStatus.NOT_FOUND,
        message:
          typeof meta?.cause === 'string' ? meta.cause : 'Record not found',
      };

    default:
      return undefined;
  }
}
