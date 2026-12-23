import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { GlobalErrorHandlerFilter } from './globalErrorHandler.filter';
import { reportException } from 'src/sentry';

// Reporting is the one side effect this filter has beyond the response and the
// log line, so it is mocked rather than left to no-op on an absent DSN — that
// would make the test pass for the wrong reason.
jest.mock('src/sentry', () => ({ reportException: jest.fn() }));
const reported = reportException as jest.Mock;

interface Sent {
  success: boolean;
  message: string;
  statusCode: number;
  errorDetails?: unknown;
}

function run(
  exception: unknown,
  request: { method?: string; url?: string; originalUrl?: string } = {},
): Sent {
  const req = {
    method: 'GET',
    url: '/thing/1',
    originalUrl: '/thing/1',
    ...request,
  };

  let body: Sent | undefined;
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn((payload: Sent) => {
      body = payload;
    }),
  };

  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  } as unknown as ArgumentsHost;

  new GlobalErrorHandlerFilter().catch(exception, host);

  expect(res.status).toHaveBeenCalledWith(body!.statusCode);
  return body!;
}

beforeAll(() => {
  jest.spyOn(Logger, 'error').mockImplementation(() => undefined);
  jest.spyOn(Logger, 'warn').mockImplementation(() => undefined);
});

afterAll(() => jest.restoreAllMocks());

describe('GlobalErrorHandlerFilter', () => {
  describe('the two kinds of 404', () => {
    /**
     * These pull in opposite directions, which is why both are pinned:
     * a service's message must survive, and the router's must not — the route
     * sweep tells a missing route from a missing record by that exact string.
     */
    it('answers an unmatched route with the sweep’s signal', () => {
      const routerThrew = new NotFoundException('Cannot GET /nope');

      const sent = run(routerThrew, { url: '/nope', originalUrl: '/nope' });

      expect(sent.statusCode).toBe(HttpStatus.NOT_FOUND);
      expect(sent.message).toBe('API Not Found');
    });

    it('matches the router on method as well as path', () => {
      const sent = run(new NotFoundException('Cannot DELETE /nope'), {
        method: 'DELETE',
        url: '/nope',
        originalUrl: '/nope',
      });

      expect(sent.message).toBe('API Not Found');
    });

    it('keeps a service’s NotFoundException message', () => {
      // The regression this guards: every 404 was rewritten to "API Not Found",
      // which told a customer their order was a broken endpoint. Nothing in the
      // codebase used this class, so it was harmless by accident — the first
      // person to reach for the idiomatic Nest exception would have lost their
      // message silently.
      const sent = run(new NotFoundException('Order not found'));

      expect(sent.statusCode).toBe(HttpStatus.NOT_FOUND);
      expect(sent.message).toBe('Order not found');
    });

    it('keeps the message when a service throws HttpException directly', () => {
      // How all 103 of this codebase's 404s are actually written today.
      const sent = run(
        new HttpException('Brand not found', HttpStatus.NOT_FOUND),
      );

      expect(sent.message).toBe('Brand not found');
    });

    it('does not mistake a service 404 that mentions another route', () => {
      const sent = run(new NotFoundException('Cannot GET /somewhere-else'), {
        url: '/thing/1',
        originalUrl: '/thing/1',
      });

      expect(sent.message).toBe('Cannot GET /somewhere-else');
    });
  });

  describe('Prisma errors reach the client as themselves', () => {
    const known = (code: string, meta?: Record<string, unknown>) =>
      new Prisma.PrismaClientKnownRequestError('raw prisma text', {
        code,
        clientVersion: 'test',
        meta,
      });

    it('a missing row on delete is a 404 with a real message', () => {
      const sent = run(known('P2025'), { method: 'DELETE' });

      expect(sent.statusCode).toBe(HttpStatus.NOT_FOUND);
      // Not the router's signal: this route exists, the record does not.
      expect(sent.message).not.toBe('API Not Found');
    });

    it('a duplicate is a 409 naming the field', () => {
      const sent = run(known('P2002', { target: ['slug'] }), {
        method: 'POST',
      });

      expect(sent.statusCode).toBe(HttpStatus.CONFLICT);
      expect(sent.message).toContain('slug');
      expect(sent.errorDetails).toEqual({ fields: ['slug'] });
    });

    it('a service’s own errorDetails travel with its message', () => {
      const sent = run(
        new BadRequestException({
          message: 'This page has 1 problem: Heading is required.',
          errorDetails: { issues: [{ path: 'sections[0].content.heading' }] },
        }),
        { method: 'PUT' },
      );

      expect(sent.statusCode).toBe(HttpStatus.BAD_REQUEST);
      expect(sent.message).toBe(
        'This page has 1 problem: Heading is required.',
      );
      expect(sent.errorDetails).toEqual({
        issues: [{ path: 'sections[0].content.heading' }],
      });
    });

    it('nothing else on an exception’s response becomes errorDetails', () => {
      const sent = run(new BadRequestException('plain'), { method: 'PUT' });
      expect(sent.errorDetails).toBeUndefined();
    });

    it('an unmapped code stays a 500 rather than being guessed at', () => {
      const sent = run(known('P2030'), { method: 'POST' });

      expect(sent.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(sent.message).toBe('Internal server error');
    });

    it('never forwards Prisma’s own text', () => {
      const sent = run(known('P2002', { target: ['slug'] }), {
        method: 'POST',
      });

      expect(JSON.stringify(sent)).not.toContain('raw prisma text');
    });
  });

  describe('the envelope', () => {
    it('is the shape every RTK Query slice unwraps', () => {
      const sent = run(new HttpException('nope', HttpStatus.FORBIDDEN));

      expect(sent).toMatchObject({
        success: false,
        message: 'nope',
        statusCode: HttpStatus.FORBIDDEN,
      });
    });

    it('redacts the guest cart token out of the logged path', () => {
      const warn = jest.spyOn(Logger, 'warn');
      warn.mockClear();

      run(new HttpException('nope', HttpStatus.BAD_REQUEST), {
        url: '/cart/guest/secret-token-value',
        originalUrl: '/cart/guest/secret-token-value',
      });

      const logged = warn.mock.calls.map((c) => String(c[0])).join(' ');
      expect(logged).not.toContain('secret-token-value');
      expect(logged).toContain('<redacted>');
    });

    it('logs a 5xx with its stack and a 4xx without', () => {
      const error = jest.spyOn(Logger, 'error');
      const warn = jest.spyOn(Logger, 'warn');

      error.mockClear();
      warn.mockClear();
      run(new HttpException('bad', HttpStatus.BAD_REQUEST));
      expect(error).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalled();

      error.mockClear();
      warn.mockClear();
      run(new Error('boom'));
      expect(error).toHaveBeenCalled();
    });
  });

  describe('what gets reported to error tracking', () => {
    beforeEach(() => reported.mockClear());

    it("reports a 5xx — the only kind that is this application's fault", () => {
      run(new Error('boom'));

      expect(reported).toHaveBeenCalledTimes(1);
      const [error, context] = reported.mock.calls[0] as [
        Error,
        { where: string; statusCode: number },
      ];
      expect(error).toBeInstanceOf(Error);
      expect(context.statusCode).toBe(500);
      expect(context.where).toBe('GET /thing/1');
    });

    it('reports nothing for a 4xx', () => {
      // A wrong password or an expired token is a normal outcome. Reporting
      // those is how an error inbox becomes noise nobody reads — and a burst
      // against a rate-limited endpoint would fill it fastest of all.
      run(new HttpException('Nope', HttpStatus.UNAUTHORIZED));
      run(new HttpException('Order not found', HttpStatus.NOT_FOUND));
      run(new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS));

      expect(reported).not.toHaveBeenCalled();
    });

    it('scrubs the guest cart token out of what it reports (F-26)', () => {
      run(new Error('boom'), {
        url: '/cart/guest/tok-1',
        originalUrl: '/cart/guest/tok-1',
      });

      const [, context] = reported.mock.calls[0] as [Error, { where: string }];
      expect(context.where).not.toContain('tok-1');
      expect(context.where).toContain('<redacted>');
    });
  });

  describe('a 400 keeps the reason it was given', () => {
    /**
     * `new BadRequestException('why')` produces an *object* response
     * (`{ message, error, statusCode }`), not a string. That case was unhandled,
     * so every one of these was answered with the constant "Bad Request" — the
     * name of the status code, in place of the reason someone wrote.
     */
    it('sends the message from BadRequestException(string)', () => {
      const sent = run(
        new BadRequestException('The "text" field must contain valid JSON'),
      );

      expect(sent.statusCode).toBe(HttpStatus.BAD_REQUEST);
      expect(sent.message).toBe('The "text" field must contain valid JSON');
    });

    it('keeps the upload allow-list message a customer needs (F-27)', () => {
      // Being told "Bad Request" when you upload a .exe tells you nothing about
      // what would have worked.
      const sent = run(
        new BadRequestException(
          'image must be one of: image/jpeg, image/png, image/webp',
        ),
      );

      expect(sent.message).toContain('image/png');
    });

    it('still prefers a class-validator array, which is more specific', () => {
      const sent = run(
        new BadRequestException({
          message: ['email must be an email', 'name should not be empty'],
          error: 'Bad Request',
          statusCode: 400,
        }),
      );

      expect(sent.message).toBe('email must be an email');
    });

    it('falls back to the generic word only when there is nothing better', () => {
      const sent = run(new BadRequestException());

      expect(sent.statusCode).toBe(HttpStatus.BAD_REQUEST);
      expect(sent.message).toBe('Bad Request');
    });
  });
});
