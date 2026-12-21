import type { INestApplication } from '@nestjs/common';
import { isLocalEnvironment } from './common/environment';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import { ErrorEnvelope, SuccessEnvelope } from './common/api-envelope';

export const SWAGGER_PATH = 'docs';

/**
 * Is the API documentation served?
 *
 * **On in development and test, off everywhere else unless asked for** — an
 * unset NODE_ENV included, so a deployment that forgot it publishes nothing. A complete map of
 * every route, role and request body is a reconnaissance document: it saves an
 * attacker the enumeration step entirely, and this API's admin surface is most
 * of it. That is not a reason to skip documentation — it is a reason for the
 * default to be the safe one and the exception to be deliberate.
 *
 * `SWAGGER_ENABLED=true` turns it on anywhere; anything else in production
 * leaves it off. Note that it is **not** behind authentication even when on:
 * the flag is the whole of the protection, so switching it on in production
 * means publishing the map.
 */
export function swaggerEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.SWAGGER_ENABLED === 'true') return true;
  if (env.SWAGGER_ENABLED === 'false') return false;
  // Fail closed: only an explicit development or test publishes by default.
  return isLocalEnvironment(env.NODE_ENV);
}

const DESCRIPTION = `
REST API for the NASCH storefront and admin console.

### Every response is wrapped

Successful responses are **not** the DTO on its own. They come back through a
single envelope, with the payload nested under \`data\`:

\`\`\`json
{ "statusCode": 200, "success": true, "message": "...", "meta": {}, "data": { } }
\`\`\`

Errors use a matching shape with \`success: false\`, no \`data\`, and the request
path and method. Both are in **Schemas** below as \`SuccessEnvelope\` and
\`ErrorEnvelope\`.

> **Request bodies and parameters below are generated from the DTOs and are
> accurate. Response payloads are documented for the storefront and checkout
> path** — sign-in and refresh, the product list and page, the basket, the
> delivery quote, placing and reading orders, starting a payment and the
> shop's public settings — and CI checks those against real responses.
> Elsewhere, read a response as "the envelope, with this endpoint's resource
> under \`data\`". A documented field is a promise; one left out is not.

### Authentication

Most endpoints need a bearer access token from \`POST /auth/login\`. Paste it
into **Authorize**. The refresh token is an httpOnly cookie and is not used
here.

### Rate limits

300 requests a minute by default; 10 a minute with a five-minute block on the
credential endpoints, and 3 per 15 minutes on \`POST /auth/forgot-password\`.
Exceeding a limit returns 429 in the error envelope.
`.trim();

/**
 * Mount Swagger, and return the path it was mounted at — or `undefined` when
 * it is switched off, so the caller can log which happened rather than leaving
 * an operator guessing why `/docs` 404s.
 */
export function setupSwagger(app: INestApplication): string | undefined {
  if (!swaggerEnabled()) return undefined;

  SwaggerModule.setup(SWAGGER_PATH, app, buildSwaggerDocument(app), {
    swaggerOptions: {
      // Keep the token across a page reload; this is a development tool.
      persistAuthorization: true,
      docExpansion: 'none',
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
  });

  return SWAGGER_PATH;
}

/** The OpenAPI document, as `/docs` serves it and the e2e drift test reads it. */
export function buildSwaggerDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('NASCH API')
    .setDescription(DESCRIPTION)
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'access-token',
    )
    .build();

  return SwaggerModule.createDocument(app, config, {
    // Both envelopes are referenced from prose rather than from a handler, so
    // nothing would pull them into the document on its own.
    extraModels: [SuccessEnvelope, ErrorEnvelope],
  });
}
