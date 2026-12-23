import { HttpStatus } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { mapPrismaError } from './prisma-error';

const known = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('raw prisma text', {
    code,
    clientVersion: 'test',
    meta,
  });

describe('mapPrismaError', () => {
  describe('the database is away', () => {
    it('is a 503 with Retry-After, not a 500', () => {
      for (const code of ['ECONNREFUSED', 'P1001', 'P2024', 'P2028']) {
        expect(mapPrismaError(known(code), 'GET')).toMatchObject({
          status: HttpStatus.SERVICE_UNAVAILABLE,
          retryAfter: 5,
        });
      }
    });

    it('reads the cause a raw query or database error carries', () => {
      const raw = new Prisma.PrismaClientKnownRequestError(
        'Raw query failed. Code: `N/A`. Message: `Server has closed the connection.`',
        { code: 'P2010', clientVersion: 'test' },
      );
      const starting = new Prisma.PrismaClientKnownRequestError(
        'Database error. Code: `57P03`. Message: `the database system is starting up`',
        { code: 'P2010', clientVersion: 'test' },
      );
      expect(mapPrismaError(raw, 'GET')?.status).toBe(503);
      expect(mapPrismaError(starting, 'GET')?.status).toBe(503);
      expect(
        mapPrismaError(new Error('Connection terminated unexpectedly'), 'GET')
          ?.status,
      ).toBe(503);
      // An ordinary bug is still nobody's guess.
      expect(
        mapPrismaError(new Error('x is undefined'), 'GET'),
      ).toBeUndefined();
    });

    it('recognises a dropped connection the driver could not classify', () => {
      const e = new Prisma.PrismaClientUnknownRequestError(
        'Error: Connection terminated unexpectedly',
        { clientVersion: 'test' },
      );
      expect(mapPrismaError(e, 'GET')?.status).toBe(
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    });
  });

  describe('P2025 — the row is not there', () => {
    it('is a 404, not a 500', () => {
      // Updating or deleting a row that does not exist is an everyday client
      // mistake. It used to be reported as the server crashing.
      expect(mapPrismaError(known('P2025'), 'DELETE')).toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
    });

    it('prefers Prisma’s own cause when it gives one', () => {
      const mapped = mapPrismaError(
        known('P2025', { cause: 'Record to delete does not exist.' }),
        'DELETE',
      );
      expect(mapped?.message).toBe('Record to delete does not exist.');
    });

    it('falls back to a plain message when it does not', () => {
      expect(mapPrismaError(known('P2025'), 'DELETE')?.message).toBe(
        'Record not found',
      );
    });
  });

  describe('P2002 — unique constraint', () => {
    it('is a 409, because the request was well formed and lost a race', () => {
      expect(
        mapPrismaError(known('P2002', { target: ['email'] }), 'POST'),
      ).toMatchObject({ status: HttpStatus.CONFLICT });
    });

    it('names the field, so a form can highlight it', () => {
      const mapped = mapPrismaError(
        known('P2002', { target: ['email'] }),
        'POST',
      );

      expect(mapped?.message).toContain('email');
      expect(mapped?.details).toEqual({ fields: ['email'] });
    });

    it('reads a composite constraint', () => {
      const mapped = mapPrismaError(
        known('P2002', { target: ['productId', 'customerId'] }),
        'POST',
      );

      expect(mapped?.message).toContain('product id and customer id');
      expect(mapped?.details).toEqual({ fields: ['productId', 'customerId'] });
    });

    // QA Q39: under @prisma/adapter-pg, meta.target is empty and the columns
    // arrive on the adapter error — every 409 used to name nothing.
    it('reads the field from the driver adapter when target is absent', () => {
      const mapped = mapPrismaError(
        known('P2002', {
          modelName: 'User',
          driverAdapterError: {
            name: 'DriverAdapterError',
            cause: {
              originalCode: '23505',
              originalMessage:
                'duplicate key value violates unique constraint "users_phoneNumber_key"',
              kind: 'UniqueConstraintViolation',
              // As Postgres reports a mixed-case column: quoted.
              constraint: { fields: ['"phoneNumber"'] },
            },
          },
        }),
        'PATCH',
      );

      expect(mapped?.message).toBe(
        'A record with this phone number already exists',
      );
      expect(mapped?.details).toEqual({ fields: ['phoneNumber'] });
      expect(JSON.stringify(mapped)).not.toContain('users_phoneNumber_key');
    });

    it('still answers when Prisma names no field', () => {
      const mapped = mapPrismaError(known('P2002'), 'POST');

      expect(mapped?.status).toBe(HttpStatus.CONFLICT);
      expect(mapped?.details).toEqual({ fields: [] });
    });
  });

  describe('P2003 — a foreign key, whose meaning depends on direction', () => {
    it('is a conflict on DELETE: the row is still referenced', () => {
      const mapped = mapPrismaError(known('P2003'), 'DELETE');

      expect(mapped?.status).toBe(HttpStatus.CONFLICT);
      expect(mapped?.message).toContain('still referenced');
    });

    it('is bad input on a write: the referenced row does not exist', () => {
      const mapped = mapPrismaError(known('P2003'), 'POST');

      expect(mapped?.status).toBe(HttpStatus.BAD_REQUEST);
      expect(mapped?.message).toContain('does not exist');
    });
  });

  describe('the rest of the mapped codes', () => {
    it.each([
      ['P2000', HttpStatus.BAD_REQUEST],
      ['P2011', HttpStatus.BAD_REQUEST],
      ['P2014', HttpStatus.CONFLICT],
    ])('%s maps to %s', (code, status) => {
      expect(mapPrismaError(known(code), 'POST')?.status).toBe(status);
    });
  });

  describe('what it refuses to guess at', () => {
    it('returns nothing for an unmapped code, so the caller keeps its 500', () => {
      // Better a logged 500 with a stack than a confident wrong answer.
      expect(mapPrismaError(known('P2030'), 'POST')).toBeUndefined();
    });

    it('returns nothing for an error that is not Prisma’s', () => {
      expect(
        mapPrismaError(new Error('something else'), 'GET'),
      ).toBeUndefined();
    });
  });

  describe('what it never leaks', () => {
    it('does not send the raw Prisma message to the client', () => {
      // Prisma's text describes the query, the model and the schema.
      for (const code of [
        'P2000',
        'P2002',
        'P2003',
        'P2011',
        'P2014',
        'P2025',
      ]) {
        const mapped = mapPrismaError(known(code, { target: ['x'] }), 'POST');
        expect(mapped?.message).not.toContain('raw prisma text');
      }
    });

    it('sends only field names as details, never the whole meta', () => {
      const mapped = mapPrismaError(
        known('P2002', { target: ['email'], modelName: 'User' }),
        'POST',
      );

      // `modelName` is schema information and has no business leaving.
      expect(mapped?.details).toEqual({ fields: ['email'] });
    });

    it('replaces a validation error message rather than forwarding it', () => {
      const validation = new Prisma.PrismaClientValidationError(
        'Unknown arg `emial` in data.emial for type UserCreateInput',
        { clientVersion: 'test' },
      );
      const mapped = mapPrismaError(validation, 'POST');

      expect(mapped?.status).toBe(HttpStatus.BAD_REQUEST);
      expect(mapped?.message).not.toContain('UserCreateInput');
      expect(mapped?.details).toBeUndefined();
    });
  });

  describe('the database being unreachable is not the caller’s fault', () => {
    it('maps an initialisation failure to 503', () => {
      const down = new Prisma.PrismaClientInitializationError(
        "Can't reach database server at db:5432",
        'test',
      );

      expect(mapPrismaError(down, 'GET')?.status).toBe(
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    });
  });
});
