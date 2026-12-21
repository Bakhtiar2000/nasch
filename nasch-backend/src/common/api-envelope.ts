import { applyDecorators, HttpStatus, type Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiResponse,
  getSchemaPath,
  type ApiResponseSchemaHost,
} from '@nestjs/swagger';

/** A schema or a `$ref`, as `@ApiResponse` takes them. */
type Schema = ApiResponseSchemaHost['schema'];

/**
 * The response envelope, as a schema Swagger can show.
 *
 * Every successful response in this API goes through `sendResponse`, so the
 * body a caller receives is **never** the DTO on its own — the payload is
 * nested under `data`. Swagger cannot work this out for itself here, because
 * every handler takes `@Res()` and returns `void`, which leaves it nothing to
 * infer from. Declaring the two envelopes explicitly is what stops the
 * published document quietly describing a shape that no endpoint returns.
 */
export class SuccessEnvelope {
  @ApiProperty({ example: 200 })
  statusCode!: number;

  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'Brand fetched successfully' })
  message!: string;

  @ApiProperty({
    required: false,
    description: 'Pagination, on list endpoints that page.',
    example: { pageNumber: 1, pageSize: 10, totalPages: 5, totalCount: 49 },
  })
  meta?: Record<string, unknown>;

  // Untyped on purpose: `unknown` would be published as `type: object`, and a
  // list endpoint's array would then contradict its own schema. Each
  // endpoint's `@ApiOkEnvelope` says what `data` is.
  @ApiProperty({
    description:
      'The payload. Its shape is whatever the endpoint returns — a DTO, an array of them, or null.',
    nullable: true,
    oneOf: [{ type: 'object' }, { type: 'array', items: {} }],
  })
  data!: unknown;
}

/**
 * The error envelope, produced by `GlobalErrorHandlerFilter`.
 *
 * Note the deliberate asymmetry with the success shape: there is no `data`, and
 * there is a `path` and `method`, because an error is worth being able to trace
 * back to the request that caused it.
 */
export class ErrorEnvelope {
  @ApiProperty({ example: false })
  success!: boolean;

  @ApiProperty({ example: 'Brand not found' })
  message!: string;

  @ApiProperty({ example: 404 })
  statusCode!: number;

  @ApiProperty({
    required: false,
    description:
      'Extra detail when there is any that is safe to send — for a unique-constraint conflict, the fields involved.',
    example: { fields: ['slug'] },
  })
  errorDetails?: Record<string, unknown>;

  @ApiProperty({ example: '/brand/8d741e60-d3a8-4122-b7e1-6356619c6e72' })
  path!: string;

  @ApiProperty({ example: 'GET' })
  method!: string;
}

/** `meta` on a paged list (`ResponseMeta` in `utils/sendResponse.ts`). */
export class PageMeta {
  @ApiProperty({ example: 1 })
  pageNumber!: number;

  @ApiProperty({ example: 10 })
  pageSize!: number;

  @ApiProperty({ example: 5 })
  totalPages!: number;

  @ApiProperty({ example: 49 })
  totalCount!: number;
}

/**
 * What one endpoint answers: the envelope, with `model` under `data` —
 * one, an array, or a paged array with `PageMeta`.
 *
 * Response models are plain classes in the module's `*.dto.ts`, so the
 * Swagger CLI plugin describes them from their TypeScript types like the
 * request DTOs, with no `@ApiProperty` to keep in step. They describe what a
 * client may rely on, not every column: a field left out is not promised.
 * `test/api-responses.e2e-spec.ts` checks real responses against them, so a
 * documented field the API stops sending fails the build.
 */
export function ApiOkEnvelope(
  model: Type<unknown>,
  options: { list?: boolean; paged?: boolean; status?: HttpStatus } = {},
) {
  const list = options.list || options.paged;
  const data: Schema = list
    ? { type: 'array', items: { $ref: getSchemaPath(model) } }
    : { $ref: getSchemaPath(model) };
  const properties: Record<string, Schema> = { data };
  if (options.paged) properties.meta = { $ref: getSchemaPath(PageMeta) };

  return applyDecorators(
    ApiExtraModels(SuccessEnvelope, PageMeta, model),
    ApiResponse({
      status: options.status ?? HttpStatus.OK,
      schema: {
        allOf: [{ $ref: getSchemaPath(SuccessEnvelope) }, { properties }],
      },
    }),
  );
}
